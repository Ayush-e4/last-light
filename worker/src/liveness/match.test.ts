import { describe, expect, it } from 'vitest';
import { pickReplacement, titleSimilarity } from './match';

// A channel running several cams at once, as Ozolio's does.
const OZOLIO = [
  {
    video: 'miami000000',
    title: 'Miami LIVE Cam | MacArthur Causeway, Biscayne Bay & Miami Skyline 24/7',
  },
  {
    video: 'waikiki0000',
    title: 'Waikiki Beach LIVE Cam | Waikiki Beach Marriott Resort & Spa, Hawaii',
  },
  {
    video: 'napili00000',
    title: 'Napili Kai Beach Resort Live Cam | Maui Beach Cam – Watch Paradise Live',
  },
];

describe('titleSimilarity', () => {
  it('ignores the words every cam title has', () => {
    expect(titleSimilarity('LIVE 24/7 4K Cam', 'Live Webcam HD Stream')).toBe(0);
  });

  it('sees the same cam through small edits', () => {
    expect(
      titleSimilarity(
        'Waikiki Beach LIVE Cam | Waikiki Beach Marriott Resort & Spa, Hawaii',
        '🔴 Waikiki Beach Live Webcam — Waikiki Beach Marriott Resort & Spa, Hawaii (4K)',
      ),
    ).toBeGreaterThan(0.8);
  });

  it('tells different cams apart', () => {
    expect(titleSimilarity(OZOLIO[0]?.title ?? '', OZOLIO[1]?.title ?? '')).toBeLessThan(0.2);
  });
});

describe('pickReplacement', () => {
  const lastWaikiki = 'Waikiki Beach LIVE Cam | Waikiki Beach Marriott Resort & Spa, Hawaii (old)';

  it('picks the stream that is the same cam on a busy channel', () => {
    expect(pickReplacement(OZOLIO, lastWaikiki, new Set(), false)?.video).toBe('waikiki0000');
  });

  it('never takes a stream another cam already uses', () => {
    expect(pickReplacement(OZOLIO, lastWaikiki, new Set(['waikiki0000']), false)).toBeNull();
  });

  it("won't guess on a busy channel without a title match", () => {
    expect(pickReplacement(OZOLIO, 'Sunset over Lake Michigan', new Set(), false)).toBeNull();
    expect(pickReplacement(OZOLIO, null, new Set(), false)).toBeNull();
  });

  it("takes a sole channel's only live stream", () => {
    const only = [{ video: 'onlyone0000', title: 'Totally renamed stream' }];
    expect(pickReplacement(only, 'Old name', new Set(), true)?.video).toBe('onlyone0000');
    expect(pickReplacement(only, 'Old name', new Set(), false)).toBeNull();
  });
});

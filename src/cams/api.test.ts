import { describe, expect, it } from 'vitest';
import { parseCamsResponse } from './api';

const good = {
  id: 'santa-monica',
  video: 'abcdefghijk',
  status: 'live',
  checkedAt: 1,
  liveAt: 2,
  timezone: 'America/Los_Angeles',
  sky: { at: 3, score: 0.8, low: 0, mid: 40, high: 50, rain: 0, horizon: 10 },
};

describe('parseCamsResponse', () => {
  it('reads a well-formed body', () => {
    expect(parseCamsResponse({ generatedAt: 9, cams: [good] })).toEqual({
      generatedAt: 9,
      cams: [good],
    });
  });

  it('skips malformed cams and keeps the rest', () => {
    const body = {
      generatedAt: 9,
      cams: [
        good,
        { ...good, video: 'too short' },
        { ...good, status: 'exploded' },
        { ...good, id: 7 },
        null,
        'cam',
      ],
    };
    expect(parseCamsResponse(body)?.cams).toEqual([good]);
  });

  it('tolerates missing optional fields and clamps the score', () => {
    const cam = { id: 'x', video: 'abcdefghijk', status: 'unknown', sky: { at: 1, score: 3 } };
    expect(parseCamsResponse({ cams: [cam] })?.cams[0]).toEqual({
      id: 'x',
      video: 'abcdefghijk',
      status: 'unknown',
      checkedAt: null,
      liveAt: null,
      timezone: null,
      sky: { at: 1, score: 1, low: 0, mid: 0, high: 0, rain: 0, horizon: 0 },
    });
  });

  it('rejects bodies that are not cam lists', () => {
    for (const body of [null, [], 'x', { cams: 'x' }, {}]) {
      expect(parseCamsResponse(body)).toBeNull();
    }
  });
});

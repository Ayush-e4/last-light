import { describe, expect, it } from 'vitest';
import { describeWatching, parseAudience, watchMessage } from './protocol';

describe('watchMessage', () => {
  it('names the cam, or null to stop', () => {
    expect(JSON.parse(watchMessage('santa-monica'))).toEqual({
      type: 'watch',
      cam: 'santa-monica',
    });
    expect(JSON.parse(watchMessage(null))).toEqual({ type: 'watch', cam: null });
  });
});

describe('parseAudience', () => {
  it('reads counts, dropping any that are not whole numbers', () => {
    const data = JSON.stringify({
      type: 'audience',
      total: 12,
      cams: { a: 3, b: -1, c: 'x', d: 1.5 },
    });
    expect(parseAudience(data)).toEqual({ type: 'audience', total: 12, cams: { a: 3 } });
  });

  it('rejects anything else', () => {
    for (const data of [
      'nope',
      'null',
      JSON.stringify({ type: 'watch', cam: 'a' }),
      JSON.stringify({ type: 'audience', total: -1, cams: {} }),
      JSON.stringify({ type: 'audience', total: 3 }),
      new ArrayBuffer(4),
    ]) {
      expect(parseAudience(data)).toBeNull();
    }
  });
});

describe('describeWatching', () => {
  it('counts the crowd, or notices you are alone', () => {
    expect(describeWatching(1)).toBe('Just you watching');
    expect(describeWatching(0)).toBe('Just you watching');
    expect(describeWatching(1204)).toBe('1,204 watching');
  });
});

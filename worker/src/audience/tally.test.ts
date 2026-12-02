import { describe, expect, it } from 'vitest';
import { parseWatch, tally } from './tally';

const KNOWN = new Set(['santa-monica', 'cafe-del-mar']);

describe('parseWatch', () => {
  it('accepts a known cam or null', () => {
    expect(parseWatch('{"type":"watch","cam":"santa-monica"}', KNOWN)).toBe('santa-monica');
    expect(parseWatch('{"type":"watch","cam":null}', KNOWN)).toBeNull();
  });

  it('ignores everything else', () => {
    for (const message of [
      '{"type":"watch","cam":"atlantis"}',
      '{"type":"watch","cam":42}',
      '{"type":"shout","cam":"santa-monica"}',
      '{"type":"watch"}',
      'not json',
      '[]',
      'null',
      `{"type":"watch","cam":"${'x'.repeat(300)}"}`,
    ]) {
      expect(parseWatch(message, KNOWN), message).toBeUndefined();
    }
    expect(parseWatch(new ArrayBuffer(8), KNOWN)).toBeUndefined();
  });
});

describe('tally', () => {
  it('counts everyone and each cam, leaving out empty cams', () => {
    expect(
      tally([
        { cam: 'santa-monica' },
        { cam: 'santa-monica' },
        { cam: 'cafe-del-mar' },
        { cam: null },
        null,
      ]),
    ).toEqual({ type: 'audience', total: 5, cams: { 'santa-monica': 2, 'cafe-del-mar': 1 } });
  });

  it('is empty with nobody there', () => {
    expect(tally([])).toEqual({ type: 'audience', total: 0, cams: {} });
  });
});

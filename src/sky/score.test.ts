import { describe, expect, it } from 'vitest';
import { skyLabel, skyScore } from './score';

const sky = (low: number, mid: number, high: number, rain = 0, horizon = 0) => ({
  low,
  mid,
  high,
  rain,
  horizon,
});

describe('skyScore', () => {
  it('rates scattered high and mid cloud above a clear sky', () => {
    expect(skyScore(sky(0, 40, 50))).toBeGreaterThan(skyScore(sky(0, 0, 0)));
    expect(skyLabel(skyScore(sky(0, 40, 50)))).toBe('vivid');
  });

  it('calls a clear sky fair', () => {
    expect(skyLabel(skyScore(sky(0, 0, 0)))).toBe('fair');
  });

  it('rates low overcast and rain as grey', () => {
    expect(skyLabel(skyScore(sky(100, 50, 50)))).toBe('grey');
    expect(skyLabel(skyScore(sky(30, 0, 0, 2)))).toBe('grey');
  });

  it('prefers some high cloud to a solid sheet of it', () => {
    expect(skyScore(sky(0, 0, 50))).toBeGreaterThan(skyScore(sky(0, 0, 100)));
  });

  it('greys out colourful cloud when low cloud blocks the light path', () => {
    const open = skyScore(sky(0, 40, 50));
    const blocked = skyScore(sky(0, 40, 50, 0, 90));
    expect(blocked).toBeLessThan(open);
    expect(skyLabel(blocked)).not.toBe('vivid');
    expect(skyScore(sky(0, 40, 50, 0, 30))).toBeGreaterThan(blocked);
  });

  it('stays between 0 and 1', () => {
    for (const low of [0, 50, 100]) {
      for (const high of [0, 50, 100]) {
        const score = skyScore(sky(low, low, high, low / 10, low));
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import { nextGoldenHour, nextSunset } from '@/sun';
import { describeStatus, formatSpan, sunStatus } from './status';

const MUMBAI = { lat: 19.08, lon: 72.88 };
const MINUTE = 60_000;

function window(after: number) {
  const golden = nextGoldenHour(after, MUMBAI.lat, MUMBAI.lon);
  if (!golden) throw new Error('Mumbai has golden hour');
  return golden;
}

describe('sunStatus', () => {
  const golden = window(Date.UTC(2026, 11, 2));
  const sunset = nextSunset(golden.start, MUMBAI.lat, MUMBAI.lon) ?? NaN;

  it('is waiting before golden hour', () => {
    expect(sunStatus(golden.start - 30 * MINUTE, MUMBAI.lat, MUMBAI.lon)).toEqual({
      kind: 'waiting',
      starts: golden.start,
    });
  });

  it('is golden while the sun is low but up', () => {
    expect(sunStatus(golden.start + MINUTE, MUMBAI.lat, MUMBAI.lon)).toEqual({
      kind: 'golden',
      sunset,
    });
  });

  it('is afterglow between sunset and the end of golden hour', () => {
    expect(sunStatus(sunset + MINUTE, MUMBAI.lat, MUMBAI.lon)).toEqual({
      kind: 'afterglow',
      ends: golden.end,
    });
  });

  it('is none in the midnight sun', () => {
    expect(sunStatus(Date.UTC(2026, 5, 21), 69.65, 18.96)).toEqual({ kind: 'none' });
  });
});

describe('formatSpan', () => {
  it('reads naturally', () => {
    expect(formatSpan(20_000)).toBe('under a minute');
    expect(formatSpan(45 * MINUTE)).toBe('45 min');
    expect(formatSpan(120 * MINUTE)).toBe('2 h');
    expect(formatSpan(200 * MINUTE)).toBe('3 h 20 min');
  });
});

describe('describeStatus', () => {
  it('words each case', () => {
    const now = 0;
    expect(describeStatus({ kind: 'golden', sunset: 12 * MINUTE }, now)).toBe(
      'Golden hour now · sun sets in 12 min',
    );
    expect(describeStatus({ kind: 'afterglow', ends: 8 * MINUTE }, now)).toBe(
      'Afterglow · fades in 8 min',
    );
    expect(describeStatus({ kind: 'waiting', starts: 90 * MINUTE }, now)).toBe(
      'Golden hour in 1 h 30 min',
    );
    expect(describeStatus({ kind: 'none' }, now)).toBe('No sunset here for now');
  });
});

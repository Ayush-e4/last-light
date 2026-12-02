import { describe, expect, it } from 'vitest';
import { CAMS, camById } from './catalog';

describe('the cam catalogue', () => {
  it('has a few dozen cams', () => {
    expect(CAMS.length).toBeGreaterThanOrEqual(40);
  });

  it('has unique ids and streams', () => {
    expect(new Set(CAMS.map((cam) => cam.id)).size).toBe(CAMS.length);
    expect(new Set(CAMS.map((cam) => cam.video)).size).toBe(CAMS.length);
  });

  it('has well-formed fields', () => {
    for (const cam of CAMS) {
      expect(cam.id, cam.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(cam.name.trim(), cam.id).not.toBe('');
      expect(cam.place.trim(), cam.id).not.toBe('');
      expect(cam.country, cam.id).toMatch(/^[A-Z]{2}$/);
      expect(Math.abs(cam.lat), cam.id).toBeLessThanOrEqual(90);
      expect(Math.abs(cam.lon), cam.id).toBeLessThanOrEqual(180);
      expect(cam.video, cam.id).toMatch(/^[\w-]{11}$/);
      expect(cam.channel, cam.id).toMatch(/^UC[\w-]{22}$/);
    }
  });

  it('runs west to east', () => {
    const lons = CAMS.map((cam) => cam.lon);
    expect(lons).toEqual([...lons].sort((a, b) => a - b));
  });

  it('leaves no stretch of more than 50° of longitude without a cam', () => {
    const lons = CAMS.map((cam) => cam.lon);
    const gaps = lons.map((lon, i) =>
      i === 0 ? lon + 360 - (lons.at(-1) ?? lon) : lon - (lons[i - 1] ?? lon),
    );
    expect(Math.max(...gaps)).toBeLessThan(50);
  });

  it('finds cams by id', () => {
    expect(camById('cafe-del-mar')?.name).toBe('Café del Mar');
    expect(camById('nowhere')).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { GLIDE_TIME, MAX_TILT, Spin } from './spin';

const RADIUS = 200;

/** Drags pointer 1 from x=0 to x=[distance] over [steps] events 16 ms apart. */
function drag(spin: Spin, distance: number, steps = 5, start = 0): number {
  spin.press(1, 0, 0, start);
  let time = start;
  for (let i = 1; i <= steps; i++) {
    time += 16;
    spin.move(1, (distance * i) / steps, 0, time, RADIUS);
  }
  return time;
}

describe('Spin', () => {
  it('turns west when dragged right, so the land follows the finger', () => {
    const spin = new Spin(0, 0);
    drag(spin, 100);
    expect(spin.lon).toBeLessThan(0);
    expect(spin.lon).toBeCloseTo((-100 / RADIUS) * (180 / Math.PI), 6);
  });

  it('tilts north when dragged down, and stops at the tilt limit', () => {
    const spin = new Spin(0, 0);
    spin.press(1, 0, 0, 0);
    spin.move(1, 0, 50, 16, RADIUS);
    expect(spin.lat).toBeGreaterThan(0);
    spin.move(1, 0, 5_000, 32, RADIUS);
    expect(spin.lat).toBe(MAX_TILT);
  });

  it('coasts after a flick and comes to rest', () => {
    const spin = new Spin(0, 0);
    const end = drag(spin, 120);
    spin.release(1, end);
    expect(spin.coasting).toBe(true);
    const released = spin.lon;
    let frames = 0;
    while (spin.step(16)) frames++;
    expect(spin.lon).toBeLessThan(released);
    expect(frames).toBeGreaterThan(10);
    expect(frames).toBeLessThan(600);
    expect(spin.coasting).toBe(false);
  });

  it("doesn't coast if the drag paused before letting go", () => {
    const spin = new Spin(0, 0);
    const end = drag(spin, 120);
    spin.release(1, end + 200);
    expect(spin.coasting).toBe(false);
  });

  it("doesn't coast when motion is reduced", () => {
    const spin = new Spin(0, 0, false);
    const end = drag(spin, 120);
    spin.release(1, end);
    expect(spin.coasting).toBe(false);
  });

  it('ignores a second finger while one is dragging', () => {
    const spin = new Spin(0, 0);
    spin.press(1, 0, 0, 0);
    expect(spin.press(2, 50, 50, 5)).toBe(false);
    expect(spin.move(2, 200, 200, 10, RADIUS)).toBe(false);
    expect(spin.lon).toBe(0);
    spin.release(2, 20);
    expect(spin.dragging).toBe(true);
  });

  it('wraps longitude and stops coasting when nudged', () => {
    const spin = new Spin(0, 178);
    const end = drag(spin, -60);
    spin.release(1, end);
    expect(spin.lon).toBeLessThan(0);
    spin.nudge(0, 6);
    expect(spin.coasting).toBe(false);
  });
});

describe('Spin.glideTo', () => {
  const run = (spin: Spin, ms: number) => {
    for (let t = 0; t < ms; t += 16) spin.step(16);
  };

  it('arrives at the place, the short way round, easing in and out', () => {
    const spin = new Spin(10, 170);
    spin.glideTo(-20, -170);
    expect(spin.gliding).toBe(true);
    spin.step(16);
    // Eased: barely moved after one frame, and eastward across the date line.
    expect(spin.lon).toBeGreaterThan(170);
    run(spin, GLIDE_TIME / 2);
    expect(Math.abs(spin.lon)).toBeGreaterThan(175);
    run(spin, GLIDE_TIME);
    expect(spin.gliding).toBe(false);
    expect(spin.lat).toBeCloseTo(-20, 6);
    expect(spin.lon).toBeCloseTo(-170, 6);
  });

  it('jumps straight there when motion is reduced', () => {
    const spin = new Spin(0, 0, false);
    spin.glideTo(30, 100);
    expect(spin.gliding).toBe(false);
    expect([spin.lat, spin.lon]).toEqual([30, 100]);
  });

  it('gives way to a drag', () => {
    const spin = new Spin(0, 0);
    spin.glideTo(30, 100);
    spin.step(100);
    spin.press(1, 0, 0, 0);
    expect(spin.gliding).toBe(false);
    expect(spin.step(16)).toBe(false);
  });

  it('never tilts past the limit', () => {
    const spin = new Spin(0, 0);
    spin.glideTo(89, 0);
    run(spin, GLIDE_TIME * 2);
    expect(spin.lat).toBe(MAX_TILT);
  });
});

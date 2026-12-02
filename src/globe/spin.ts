/**
 * Turning the globe by hand: drag to spin, let go and it coasts to a stop. Pure state, no DOM,
 * so it can be tested and stepped from the render loop without allocating.
 */
import { wrapLongitude } from '@/sun';

const DEG = 180 / Math.PI;
/** How quickly a coasting globe slows down: velocity falls by 1/e every this many ms. */
const COAST_TIME = 325;
/** Below this speed (degrees per ms) a coasting globe stops. */
const REST_SPEED = 0.0004;
/** A drag that paused this long before letting go doesn't coast. */
const HOLD_TIME = 80;
/** How far the globe tilts towards a pole; beyond this the view gets disorienting. */
export const MAX_TILT = 75;
/** How long a glide to a new place takes. */
export const GLIDE_TIME = 1600;

interface Glide {
  fromLat: number;
  fromLon: number;
  dLat: number;
  /** The short way round, so a glide never spins past half the globe. */
  dLon: number;
  elapsed: number;
}

export class Spin {
  lat: number;
  lon: number;
  private latSpeed = 0;
  private lonSpeed = 0;
  private pointer: number | null = null;
  private lastX = 0;
  private lastY = 0;
  private lastTime = 0;
  private glide: Glide | null = null;

  constructor(
    lat: number,
    lon: number,
    private readonly coasts = true,
  ) {
    this.lat = clampTilt(lat);
    this.lon = wrapLongitude(lon);
  }

  get dragging(): boolean {
    return this.pointer !== null;
  }

  get coasting(): boolean {
    return this.pointer === null && (this.latSpeed !== 0 || this.lonSpeed !== 0);
  }

  get gliding(): boolean {
    return this.glide !== null;
  }

  /**
   * Turns the globe smoothly to face ([lat], [lon]), or jumps there if the globe doesn't coast
   * (reduced motion). Any drag or key press takes over from it.
   */
  glideTo(lat: number, lon: number): void {
    this.stop();
    const target = clampTilt(lat);
    if (!this.coasts) {
      this.lat = target;
      this.lon = wrapLongitude(lon);
      return;
    }
    this.glide = {
      fromLat: this.lat,
      fromLon: this.lon,
      dLat: target - this.lat,
      dLon: wrapLongitude(lon - this.lon),
      elapsed: 0,
    };
  }

  /** Starts a drag with [pointer] at ([x], [y]). Ignored while another pointer is dragging. */
  press(pointer: number, x: number, y: number, time: number): boolean {
    if (this.pointer !== null) return false;
    this.pointer = pointer;
    this.lastX = x;
    this.lastY = y;
    this.lastTime = time;
    this.stop();
    return true;
  }

  /**
   * Moves the drag to ([x], [y]) on a globe of [radius] CSS pixels, so the place under the
   * finger roughly follows it. Returns whether the globe turned.
   */
  move(pointer: number, x: number, y: number, time: number, radius: number): boolean {
    if (pointer !== this.pointer) return false;
    const dLon = (-(x - this.lastX) / radius) * DEG;
    const dLat = ((y - this.lastY) / radius) * DEG;
    const elapsed = Math.max(1, time - this.lastTime);
    this.turn(dLat, dLon);
    // Smooth the speed so one jittery event doesn't decide the coast.
    this.latSpeed = 0.7 * (dLat / elapsed) + 0.3 * this.latSpeed;
    this.lonSpeed = 0.7 * (dLon / elapsed) + 0.3 * this.lonSpeed;
    this.lastX = x;
    this.lastY = y;
    this.lastTime = time;
    return true;
  }

  /** Ends the drag with [pointer]; the globe coasts if it was still moving. */
  release(pointer: number, time: number): void {
    if (pointer !== this.pointer) return;
    this.pointer = null;
    if (!this.coasts || time - this.lastTime > HOLD_TIME) this.stop();
  }

  /** Turns the globe by a fixed step, as the arrow keys do. */
  nudge(dLat: number, dLon: number): void {
    this.stop();
    this.turn(dLat, dLon);
  }

  /** Advances a gliding or coasting globe by [elapsed] ms. Returns whether it moved. */
  step(elapsed: number): boolean {
    if (this.glide) return this.stepGlide(elapsed);
    if (!this.coasting) return false;
    this.turn(this.latSpeed * elapsed, this.lonSpeed * elapsed);
    const decay = Math.exp(-elapsed / COAST_TIME);
    this.latSpeed *= decay;
    this.lonSpeed *= decay;
    if (Math.hypot(this.latSpeed, this.lonSpeed) < REST_SPEED) this.stop();
    return true;
  }

  private stepGlide(elapsed: number): boolean {
    const glide = this.glide;
    if (!glide) return false;
    glide.elapsed += elapsed;
    const t = Math.min(1, glide.elapsed / GLIDE_TIME);
    // Ease in and out, so it sets off and arrives gently.
    const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    this.lat = glide.fromLat + glide.dLat * eased;
    this.lon = wrapLongitude(glide.fromLon + glide.dLon * eased);
    if (t >= 1) this.glide = null;
    return true;
  }

  private turn(dLat: number, dLon: number): void {
    const lat = clampTilt(this.lat + dLat);
    if (lat !== this.lat + dLat) this.latSpeed = 0;
    this.lat = lat;
    this.lon = wrapLongitude(this.lon + dLon);
  }

  private stop(): void {
    this.latSpeed = 0;
    this.lonSpeed = 0;
    this.glide = null;
  }
}

function clampTilt(lat: number): number {
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, lat));
}

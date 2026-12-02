/**
 * The geometry of looking at the globe: which way it's turned, and how screen points map to
 * places on Earth and back.
 *
 * Earth frame: +y through the North Pole, +z through (0°, 0°), +x through (0°, 90°E).
 * View frame: +x right, +y up, +z towards the viewer. The globe is drawn orthographically,
 * as a disc of [radius] pixels centred on ([cx], [cy]) in CSS pixels with y pointing down.
 */

const DEG = Math.PI / 180;

/** Where the globe is on screen and which place faces the viewer. */
export interface View {
  /** Latitude and longitude of the point at the centre of the disc, in degrees. */
  lat: number;
  lon: number;
  cx: number;
  cy: number;
  radius: number;
}

export interface LatLon {
  lat: number;
  lon: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** Whether the point is on the near side of the globe. */
  visible: boolean;
}

/**
 * Writes into [out] (column-major, ready for a mat3 uniform) the rotation that takes a
 * view-frame direction to the Earth frame, for a globe with ([lat], [lon]) facing the viewer.
 */
export function writeRotation(lat: number, lon: number, out: Float32Array): Float32Array {
  const sinLat = Math.sin(lat * DEG);
  const cosLat = Math.cos(lat * DEG);
  const sinLon = Math.sin(lon * DEG);
  const cosLon = Math.cos(lon * DEG);
  out[0] = cosLon;
  out[1] = 0;
  out[2] = -sinLon;
  out[3] = -sinLon * sinLat;
  out[4] = cosLat;
  out[5] = -cosLon * sinLat;
  out[6] = sinLon * cosLat;
  out[7] = sinLat;
  out[8] = cosLon * cosLat;
  return out;
}

/** Writes the Earth-frame unit vector pointing at ([lat], [lon]) into [out]. */
export function writeDirection(lat: number, lon: number, out: Float32Array): Float32Array {
  const cosLat = Math.cos(lat * DEG);
  out[0] = cosLat * Math.sin(lon * DEG);
  out[1] = Math.sin(lat * DEG);
  out[2] = cosLat * Math.cos(lon * DEG);
  return out;
}

interface Vector {
  x: number;
  y: number;
  z: number;
}

const turned: Vector = { x: 0, y: 0, z: 0 };

/**
 * Turns ([x], [y], [z]) by the rotation in [writeRotation] (view to Earth) or, when [inverse],
 * by its transpose (Earth to view). Writes into a shared vector, so read it before calling again.
 */
function turn(lat: number, lon: number, x: number, y: number, z: number, inverse: boolean): Vector {
  const sinLat = Math.sin(lat * DEG);
  const cosLat = Math.cos(lat * DEG);
  const sinLon = Math.sin(lon * DEG);
  const cosLon = Math.cos(lon * DEG);
  if (inverse) {
    turned.x = cosLon * x - sinLon * z;
    turned.y = -sinLon * sinLat * x + cosLat * y - cosLon * sinLat * z;
    turned.z = sinLon * cosLat * x + sinLat * y + cosLon * cosLat * z;
  } else {
    turned.x = cosLon * x - sinLon * sinLat * y + sinLon * cosLat * z;
    turned.y = cosLat * y + sinLat * z;
    turned.z = -sinLon * x - cosLon * sinLat * y + cosLon * cosLat * z;
  }
  return turned;
}

/** The place under screen point ([x], [y]), or null if the point is off the globe. */
export function pick(view: View, x: number, y: number): LatLon | null {
  const px = (x - view.cx) / view.radius;
  const py = -(y - view.cy) / view.radius;
  const distance2 = px * px + py * py;
  if (distance2 > 1) return null;
  const e = turn(view.lat, view.lon, px, py, Math.sqrt(1 - distance2), false);
  return { lat: Math.asin(Math.max(-1, Math.min(1, e.y))) / DEG, lon: Math.atan2(e.x, e.z) / DEG };
}

/** Where ([lat], [lon]) appears on screen. Writes into [out] to keep render loops allocation-free. */
export function project(view: View, lat: number, lon: number, out: ScreenPoint): ScreenPoint {
  const cosLat = Math.cos(lat * DEG);
  const ex = cosLat * Math.sin(lon * DEG);
  const ez = cosLat * Math.cos(lon * DEG);
  const v = turn(view.lat, view.lon, ex, Math.sin(lat * DEG), ez, true);
  out.x = view.cx + view.radius * v.x;
  out.y = view.cy - view.radius * v.y;
  out.visible = v.z > 0;
  return out;
}

/** Where the globe sits in a [width] × [height] CSS-pixel viewport. */
export function layout(width: number, height: number): Pick<View, 'cx' | 'cy' | 'radius'> {
  const radius = Math.max(1, Math.min(width * 0.44, height * 0.36));
  // Tall screens have room to centre it; wide ones nudge it down, clear of the title.
  const cy = height > width ? height * 0.54 : height * 0.56;
  return { cx: width / 2, cy, radius };
}

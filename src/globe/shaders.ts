/**
 * The globe is one full-screen triangle. The fragment shader finds the point on the sphere
 * under each pixel, lights it by the sun's elevation there, and paints the golden-hour band
 * and the atmosphere's rim.
 */

/** Covers the screen with a single triangle generated from gl_VertexID; no buffers needed. */
export const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 u_center;      // disc centre, device pixels, y up
uniform float u_radius;     // disc radius, device pixels
uniform mat3 u_rotation;    // view frame to Earth frame
uniform vec3 u_sun;         // Earth-frame direction of the subsolar point
uniform sampler2D u_day;
uniform sampler2D u_night;
uniform float u_dayMix;     // 0 until the day map arrives, then fades to 1
uniform float u_nightMix;

out vec4 outColor;

const float PI = 3.141592653589793;
const float HALO = 0.07;    // atmosphere thickness beyond the limb, in globe radii
const vec3 SPACE = vec3(0.027, 0.043, 0.078);
const vec3 OCEAN = vec3(0.04, 0.13, 0.27);
const vec3 SKY = vec3(0.35, 0.6, 1.0);
const vec3 GOLD = vec3(1.0, 0.7, 0.28);
const vec3 EMBER = vec3(1.0, 0.42, 0.2);

float elevationAt(vec3 earth) {
  return degrees(asin(clamp(dot(earth, u_sun), -1.0, 1.0)));
}

// How strongly golden-hour light falls on a place with the sun at this elevation: the band
// from +6 to -4 degrees, brightest just as the sun touches the horizon.
float goldenAt(float elevation) {
  float x = (elevation - 0.5) / 5.5;
  return exp(-x * x);
}

vec3 goldAt(float elevation) {
  return mix(EMBER, GOLD, smoothstep(-4.0, 6.0, elevation));
}

// The colour of the air at a place: blue by day, gold at the terminator, nothing at night.
vec3 airAt(float elevation) {
  return SKY * smoothstep(-2.0, 14.0, elevation) + goldAt(elevation) * goldenAt(elevation);
}

// Texture gradients for an equirectangular map, without the seam that mipmapping leaves where
// longitude wraps: take the smaller of two estimates, one of which is seam-free. Computed once,
// in uniform control flow, so the maps can be sampled only where the globe is.
void mapGradients(vec2 uv, out vec2 dx, out vec2 dy) {
  dx = dFdx(uv);
  dy = dFdy(uv);
  float wrapped = fract(uv.x + 0.5);
  float wrappedDx = dFdx(wrapped);
  float wrappedDy = dFdy(wrapped);
  if (abs(wrappedDx) < abs(dx.x)) dx.x = wrappedDx;
  if (abs(wrappedDy) < abs(dy.x)) dy.x = wrappedDy;
}

// A little noise hides the banding in dark gradients.
vec4 dithered(vec3 color) {
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  return vec4(color + (noise - 0.5) / 255.0, 1.0);
}

vec3 screen(vec3 base, vec3 light) {
  return 1.0 - (1.0 - base) * (1.0 - light);
}

void main() {
  vec2 p = (gl_FragCoord.xy - u_center) / u_radius;
  float distance = length(p);

  // The sphere's surface under this pixel (clamped to the limb outside the disc, so the
  // texture derivatives stay well defined across the whole screen).
  vec3 normal = vec3(p, sqrt(max(0.0, 1.0 - distance * distance)));
  if (distance > 1.0) normal = vec3(p / distance, 0.0);
  vec3 earth = u_rotation * normal;
  vec2 uv = vec2(atan(earth.x, earth.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(earth.y, -1.0, 1.0)) / PI);
  float elevation = elevationAt(earth);
  vec2 dx, dy;
  mapGradients(uv, dx, dy);

  float outside = max(0.0, distance - 1.0) / HALO;
  vec3 halo = airAt(elevation) * exp(-outside * 3.0) * (1.0 - smoothstep(0.6, 1.0, outside)) * 0.6;
  vec3 background = SPACE + halo;
  float coverage = clamp((1.0 - distance) * u_radius + 0.5, 0.0, 1.0);
  // Most of a wide screen is space: skip the texture work there.
  if (coverage <= 0.0) {
    outColor = dithered(background);
    return;
  }

  vec3 day = mix(OCEAN, textureGrad(u_day, uv, dx, dy).rgb, u_dayMix);
  vec3 night = textureGrad(u_night, uv, dx, dy).rgb * u_nightMix;
  // The night map is moonlit; keep the land faint and let the city lights glow warm.
  float glow = max(0.0, dot(night, vec3(0.3, 0.5, 0.2)) - 0.22);
  vec3 dark = night * 0.38 + vec3(1.0, 0.78, 0.5) * glow * 2.2 + day * 0.02;
  vec3 lit = day * (0.45 + 0.55 * smoothstep(0.0, 35.0, elevation));
  // Low sun warms the land for a while before it sets.
  lit *= mix(vec3(1.0), vec3(1.15, 0.92, 0.72), smoothstep(14.0, 0.0, elevation));
  vec3 surface = mix(dark, lit, smoothstep(-7.0, 2.0, elevation));
  surface = screen(surface, goldAt(elevation) * goldenAt(elevation) * 0.3);
  float rim = pow(1.0 - normal.z, 3.0);
  surface += airAt(elevation) * rim * 0.45;

  outColor = dithered(mix(background, surface, coverage));
}
`;

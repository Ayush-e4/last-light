/**
 * Puts a live globe on a canvas: sizes it, spins it under the pointer and arrow keys, keeps the
 * sun in its real place, and fades the Earth's imagery in once it arrives. Draws only when
 * something changed, so an idle globe costs nothing.
 */
import { subsolarPoint, wrapLongitude } from '@/sun';
import { GlobeRenderer, type Scene } from './renderer';
import { Spin } from './spin';
import { loadMap, mapUrl, mapWidth, type MapKind } from './textures';
import { layout } from './view';

export type GlobeState = 'loading' | 'ready' | 'imageless' | 'unsupported';

/** Opening tilt: a little north, where most people live. */
const OPENING_LAT = 18;
/** Highest device-pixel ratio worth drawing at; beyond it phones pay a lot for little. */
const MAX_PIXEL_RATIO = 2;
const FADE_TIME = 600;
const SUN_REFRESH = 15_000;
const KEY_STEP = 6;
const KEY_TURNS: Record<string, [number, number]> = {
  ArrowUp: [KEY_STEP, 0],
  ArrowDown: [-KEY_STEP, 0],
  ArrowLeft: [0, -KEY_STEP],
  ArrowRight: [0, KEY_STEP],
};

/** Mounts the globe on [canvas] and returns a function that tears it down. */
export function mountGlobe(
  canvas: HTMLCanvasElement,
  onState: (state: GlobeState) => void,
): () => void {
  let renderer = createRenderer(canvas);
  if (!renderer) {
    onState('unsupported');
    return () => {};
  }

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sun = subsolarPoint(Date.now());
  // Face the evening terminator: places 90° east of the subsolar point are watching sunset.
  const spin = new Spin(OPENING_LAT, wrapLongitude(sun.lon + 90), !calm);
  const scene: Scene = {
    width: 1,
    height: 1,
    cx: 0,
    cy: 0,
    radius: 1,
    lat: spin.lat,
    lon: spin.lon,
    sunLat: sun.lat,
    sunLon: sun.lon,
    dayMix: 0,
    nightMix: 0,
  };
  const fades: Record<MapKind, number | null> = { day: null, night: null };
  let cssRadius = 1;
  let frame = 0;
  let lastFrame = 0;
  let loads = new AbortController();

  const tick = (time: number) => {
    frame = 0;
    const elapsed = lastFrame ? Math.min(50, time - lastFrame) : 16;
    lastFrame = time;
    const moving = spin.step(elapsed);
    scene.lat = spin.lat;
    scene.lon = spin.lon;
    const dayFading = advanceFade('day', time);
    const nightFading = advanceFade('night', time);
    renderer?.draw(scene);
    if (moving || dayFading || nightFading) request();
    else lastFrame = 0;
  };
  const request = () => {
    if (!frame && renderer) frame = requestAnimationFrame(tick);
  };

  function advanceFade(kind: MapKind, time: number): boolean {
    const start = fades[kind];
    if (start === null) return false;
    const mix = calm ? 1 : Math.min(1, (time - start) / FADE_TIME);
    if (kind === 'day') scene.dayMix = mix;
    else scene.nightMix = mix;
    if (mix >= 1) fades[kind] = null;
    return mix < 1;
  }

  const resize = (width: number, height: number, ratio: number) => {
    const cssWidth = canvas.clientWidth || 1;
    const cssHeight = canvas.clientHeight || 1;
    const place = layout(cssWidth, cssHeight);
    cssRadius = place.radius;
    scene.width = Math.max(1, Math.round(width));
    scene.height = Math.max(1, Math.round(height));
    scene.cx = place.cx * ratio;
    scene.cy = place.cy * ratio;
    scene.radius = place.radius * ratio;
    request();
  };
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    const { width, height } = entry.contentRect;
    // Prefer the exact device-pixel size; derive the ratio from it rather than trusting
    // devicePixelRatio to agree (zoom and emulation can make them differ).
    const exact = entry.devicePixelContentBoxSize?.[0];
    const native = exact && width > 0 ? exact.inlineSize / width : window.devicePixelRatio || 1;
    const ratio = Math.min(native, MAX_PIXEL_RATIO);
    const scale = ratio / native;
    if (exact) resize(exact.inlineSize * scale, exact.blockSize * scale, ratio);
    else resize(width * ratio, height * ratio, ratio);
  });
  observer.observe(canvas);

  async function loadMaps() {
    if (!renderer) return;
    const signal = loads.signal;
    const width = mapWidth(scene.radius, renderer.maxTextureSize);
    const results = await Promise.allSettled(
      (['day', 'night'] as const).map(async (kind) => {
        const image = await loadMap(mapUrl(kind, width), signal);
        if (signal.aborted || !renderer) return image.close();
        renderer.setMap(kind, image);
        image.close();
        fades[kind] = performance.now();
        request();
      }),
    );
    if (signal.aborted) return;
    onState(results.every((result) => result.status === 'fulfilled') ? 'ready' : 'imageless');
  }
  // Wait a frame so the first layout has sized the globe before choosing a map size.
  requestAnimationFrame(() => void loadMaps());

  const onPointerDown = (event: PointerEvent) => {
    if (!spin.press(event.pointerId, event.clientX, event.clientY, event.timeStamp)) return;
    canvas.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const { pointerId, clientX, clientY, timeStamp } = event;
    if (spin.move(pointerId, clientX, clientY, timeStamp, cssRadius)) request();
  };
  const onPointerUp = (event: PointerEvent) => {
    spin.release(event.pointerId, event.timeStamp);
    request();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const turn = KEY_TURNS[event.key];
    if (!turn) return;
    event.preventDefault();
    spin.nudge(turn[0], turn[1]);
    request();
  };
  const sunTimer = window.setInterval(() => {
    const now = subsolarPoint(Date.now());
    scene.sunLat = now.lat;
    scene.sunLon = now.lon;
    request();
  }, SUN_REFRESH);

  const onContextLost = (event: Event) => {
    event.preventDefault();
    loads.abort();
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const onContextRestored = () => {
    renderer = createRenderer(canvas);
    if (!renderer) return onState('unsupported');
    loads = new AbortController();
    scene.dayMix = 0;
    scene.nightMix = 0;
    void loadMaps();
    request();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  return () => {
    loads.abort();
    observer.disconnect();
    window.clearInterval(sunTimer);
    cancelAnimationFrame(frame);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('keydown', onKeyDown);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    renderer?.dispose();
    renderer = null;
  };
}

/** A renderer, or null if WebGL2 is missing or the shaders won't build on this GPU. */
function createRenderer(canvas: HTMLCanvasElement): GlobeRenderer | null {
  try {
    return GlobeRenderer.create(canvas);
  } catch (error) {
    console.warn('Last Light: falling back to a still globe.', error);
    return null;
  }
}

/**
 * Puts a live globe on a canvas: sizes it, spins it under the pointer and arrow keys, keeps the
 * sun in its real place, marks the cams and lets you pick one, and fades the Earth's imagery in
 * once it arrives. Draws only when something changed, so an idle globe costs nothing.
 */
import { subsolarPoint, wrapLongitude } from '@/sun';
import { placeAt } from './hit';
import { attachInput } from './input';
import { GlobeRenderer, type Scene } from './renderer';
import { Spin } from './spin';
import { loadMap, mapUrl, mapWidth, type MapKind } from './textures';
import { layout, type View } from './view';

export type GlobeState = 'loading' | 'ready' | 'imageless' | 'unsupported';

/** Opening tilt: a little north, where most people live. */
const OPENING_LAT = 18;
/** Highest device-pixel ratio worth drawing at; beyond it phones pay a lot for little. */
const MAX_PIXEL_RATIO = 2;
const FADE_TIME = 600;
const SUN_REFRESH = 15_000;
/** How close (CSS pixels) a tap must land to a dot to pick it. */
const MOUSE_REACH = 12;
const TOUCH_REACH = 24;

export interface GlobeOptions {
  /** The places to mark, in order; selections are indexes into this list. */
  places: readonly { lat: number; lon: number }[];
  onState(state: GlobeState): void;
  /** A place was tapped (its index), or empty globe was (-1). */
  onSelect(index: number): void;
}

export interface GlobeHandle {
  /** Highlights the place at [index], or none for -1. */
  select(index: number): void;
  /** Turns the globe smoothly to face the place at [index]. */
  focus(index: number): void;
  destroy(): void;
}

/** Mounts the globe on [canvas]. */
export function mountGlobe(canvas: HTMLCanvasElement, options: GlobeOptions): GlobeHandle {
  const { places, onState, onSelect } = options;
  let renderer = createRenderer(canvas, places);
  if (!renderer) {
    onState('unsupported');
    return { select: () => {}, focus: () => {}, destroy: () => {} };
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
    pixelRatio: 1,
    selected: -1,
  };
  /** The same view in CSS pixels, for hit-testing pointer events. */
  const view: View = { lat: spin.lat, lon: spin.lon, cx: 0, cy: 0, radius: 1 };
  const fades: Record<MapKind, number | null> = { day: null, night: null };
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
    setMoving(moving);
    if (moving || dayFading || nightFading) request();
    else lastFrame = 0;
  };
  // Says on the canvas whether the globe is turning, for tests and styles; written only when
  // it changes, never every frame.
  let motion = '';
  const setMoving = (moving: boolean) => {
    const next = moving ? 'moving' : 'still';
    if (next === motion) return;
    motion = next;
    canvas.dataset.motion = next;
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
    view.cx = place.cx;
    view.cy = place.cy;
    view.radius = place.radius;
    scene.pixelRatio = ratio;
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

  const pickAt = (x: number, y: number, reach: number) => {
    view.lat = spin.lat;
    view.lon = spin.lon;
    return placeAt(view, places, x, y, reach);
  };
  const detachInput = attachInput(canvas, spin, {
    radius: () => view.radius,
    changed: request,
    tap(x, y, touch) {
      onSelect(pickAt(x, y, touch ? TOUCH_REACH : MOUSE_REACH));
    },
    pickable: (x, y) => pickAt(x, y, MOUSE_REACH) >= 0,
  });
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
    renderer = createRenderer(canvas, places);
    if (!renderer) return onState('unsupported');
    loads = new AbortController();
    scene.dayMix = 0;
    scene.nightMix = 0;
    void loadMaps();
    request();
  };

  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  return {
    select(index) {
      scene.selected = index;
      request();
    },
    focus(index) {
      const place = places[index];
      if (!place) return;
      spin.glideTo(place.lat, place.lon);
      request();
    },
    destroy() {
      loads.abort();
      observer.disconnect();
      window.clearInterval(sunTimer);
      cancelAnimationFrame(frame);
      detachInput();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      renderer?.dispose();
      renderer = null;
    },
  };
}

/** A renderer, or null if WebGL2 is missing or the shaders won't build on this GPU. */
function createRenderer(
  canvas: HTMLCanvasElement,
  places: GlobeOptions['places'],
): GlobeRenderer | null {
  try {
    const renderer = GlobeRenderer.create(canvas);
    renderer?.setPlaces(places);
    return renderer;
  } catch (error) {
    console.warn('Last Light: falling back to a still globe.', error);
    return null;
  }
}

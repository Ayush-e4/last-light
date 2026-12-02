/**
 * The Earth's day and night imagery (NASA Blue Marble and Earth at Night), as equirectangular
 * AVIF maps in two sizes. Files are versioned by folder so they can be cached forever.
 */

export type MapKind = 'day' | 'night';
export type MapWidth = 2048 | 4096;

/** Maps under this many texels around the equator look soft; above it, 4096 is worth its weight. */
const SHARP_ENOUGH = 2560;

/**
 * The smallest map that stays sharp on a globe of [radius] device pixels: around the equator,
 * at the centre of the disc, one texel should cover about one pixel.
 */
export function mapWidth(radius: number, maxTextureSize: number): MapWidth {
  return 2 * Math.PI * radius > SHARP_ENOUGH && maxTextureSize >= 4096 ? 4096 : 2048;
}

export function mapUrl(kind: MapKind, width: MapWidth): string {
  return `/earth/v1/${kind}-${width}.avif`;
}

/** Downloads and decodes a map off the main thread. */
export async function loadMap(url: string, signal: AbortSignal): Promise<ImageBitmap> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Couldn't load ${url}: HTTP ${response.status}`);
  const blob = await response.blob();
  return createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

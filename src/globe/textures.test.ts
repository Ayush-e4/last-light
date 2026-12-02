import { describe, expect, it } from 'vitest';
import { mapUrl, mapWidth } from './textures';

describe('mapWidth', () => {
  it('sends phones the small map and big screens the large one', () => {
    expect(mapWidth(170 * 2, 16_384)).toBe(2048);
    expect(mapWidth(324 * 2, 16_384)).toBe(4096);
  });

  it('never asks for more than the GPU can hold', () => {
    expect(mapWidth(2_000, 2_048)).toBe(2048);
  });
});

describe('mapUrl', () => {
  it('points at the versioned, cache-forever folder', () => {
    expect(mapUrl('night', 4096)).toBe('/earth/v1/night-4096.avif');
  });
});

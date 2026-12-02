/**
 * The live sunset cams. One list, in data/cams.json, shared by the site and the backend, which
 * keeps checking that each stream is still live.
 */
import data from '../../data/cams.json';

export interface Cam {
  /** Stable slug, used in URLs. */
  id: string;
  name: string;
  /** Region or island, for the caption under the name. */
  place: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  lat: number;
  lon: number;
  /** YouTube video id of the live stream. */
  video: string;
  /** YouTube channel id, to find the stream again if its video id changes. */
  channel: string;
}

/** Every cam, west to east. */
export const CAMS: readonly Cam[] = data.cams;

export function camById(id: string): Cam | undefined {
  return CAMS.find((cam) => cam.id === id);
}

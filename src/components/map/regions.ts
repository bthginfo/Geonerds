import type { MapRegion } from "./world-map";

/** Start views per continent, so a phone does not open on a 40-pixel Europe. */
export const REGION_VIEW: Record<string, MapRegion> = {
  Africa: { west: -20, south: -36, east: 54, north: 38 },
  Americas: { west: -135, south: -56, east: -34, north: 62 },
  Asia: { west: 26, south: -11, east: 146, north: 55 },
  Europe: { west: -24, south: 34, east: 48, north: 70 },
  // Centred on the Pacific: Samoa and Tonga lie across the date line from Fiji.
  Oceania: { west: 112, south: -48, east: -168, north: 20, centerLng: 165 },
};

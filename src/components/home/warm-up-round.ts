import { geoArea, geoCentroid, geoDistance } from "d3-geo";
import type { Country } from "@/lib/types";
import { sample, shuffle } from "@/lib/utils";

/** The questions of the playable globe on the home page. */
export interface WarmUpRound { answer: Country; options: Country[] }

/** Everybody can start; a streak brings in lesser-known countries. */
export function tierFor(streak: number): number {
  return streak < 3 ? 1 : streak < 7 ? 2 : 3;
}

/** The lit country has a shape on the small world file; wrong options come from close by. */
export function dealWarmUp(pool: readonly Country[], streak: number, recent: readonly string[], random: () => number = Math.random): WarmUpRound {
  const tier = tierFor(streak);
  const open = pool.filter((country) => country.difficulty <= tier && !recent.includes(country.cca3));
  const answer = sample(open.length ? open : pool, 1, random)[0];
  const others = pool.filter((country) => country.cca3 !== answer.cca3 && country.difficulty <= tier + 1);
  const near = sample(others.filter((country) => country.subregion === answer.subregion), 3, random);
  const wider = sample(others.filter((country) => country.region === answer.region && !near.includes(country)), 3 - near.length, random);
  const any = sample(others.filter((country) => !near.includes(country) && !wider.includes(country)), 3 - near.length - wider.length, random);
  return { answer, options: shuffle([answer, ...near, ...wider, ...any], random) };
}

export interface GlobeView { lon: number; lat: number; zoom: number }

/** Where to look, and how close, so that the main part of a country is easy to make out. */
export function viewOf(geometry: GeoJSON.Geometry): GlobeView {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  let main: GeoJSON.Polygon | null = null, size = -1;
  for (const coordinates of polygons) {
    const part: GeoJSON.Polygon = { type: "Polygon", coordinates }, area = geoArea(part);
    if (area > size && area < 2 * Math.PI) { main = part; size = area; }
  }
  if (!main) return { lon: 0, lat: 20, zoom: 1 };
  const center = geoCentroid(main);
  const radius = Math.max(...main.coordinates[0].map((point) => geoDistance(center, [point[0], point[1]])));
  return { lon: center[0], lat: Math.max(-58, Math.min(62, center[1])), zoom: Math.max(1, Math.min(2.7, 0.36 / Math.sin(Math.min(radius, Math.PI / 2)))) };
}

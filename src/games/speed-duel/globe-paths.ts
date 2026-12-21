import { geoCentroid, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import type { CountryFeature } from "@/lib/geo";

export const GLOBE_SIZE = 150;
const GRATICULE = geoGraticule10();

export interface GlobePaths { grid: string; target: string; rest: string }

/** The small globe of a map question as plain drawing paths, turned to the country in question. */
export function globePaths(features: readonly CountryFeature[], ccn3: string | null, area: number): GlobePaths | null {
  const target = features.find((f) => String(f.id) === ccn3);
  if (!target) return null;
  const [lon, lat] = geoCentroid(target as GeoJSON.Feature);
  const zoom = Math.min(2.7, Math.max(1.05, 1900 / Math.sqrt(area)));
  const middle = GLOBE_SIZE / 2;
  const path = geoPath(geoOrthographic().rotate([-lon, -lat * 0.9]).scale((middle - 2) * zoom).translate([middle, middle]).clipAngle(90)).digits(1);
  return {
    grid: path(GRATICULE) ?? "", target: path(target as GeoJSON.Feature) ?? "",
    rest: path({ type: "FeatureCollection", features: features.filter((f) => f !== target) } as GeoJSON.FeatureCollection) ?? "",
  };
}

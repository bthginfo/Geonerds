import { feature } from "topojson-client";
import { geoArea, geoContains } from "d3-geo";
import { geometryAreaScore } from "@/lib/geometry";
import { haversineKm } from "@/lib/utils";
import { COMPANION_FEATURE_NAMES, mergedCompanionGeometries } from "@/lib/geo-companions";

export interface CountryFeature {
  type: "Feature";
  id: string;
  properties: { name: string };
  geometry: GeoJSON.Geometry;
}

type Resolution = "10m" | "50m" | "110m";

/**
 * A few tiny Natural Earth islets (Maldives at 1:10m) have reversed winding, so
 * d3 reads them as "the whole globe minus the islet" and floods any map that
 * draws them. No real country part covers more than a hemisphere, so such small
 * inverted rings are dropped.
 */
export function dropInvertedIslets(geometry: GeoJSON.Geometry): GeoJSON.Geometry {
  const inverted = (polygon: GeoJSON.Position[][]) => polygon[0].length <= 16 && geoArea({ type: "Polygon", coordinates: polygon }) > 2 * Math.PI;
  if (geometry.type === "Polygon") return geometry;
  if (geometry.type !== "MultiPolygon") return geometry;
  const kept = geometry.coordinates.filter((polygon) => !inverted(polygon));
  return kept.length === geometry.coordinates.length || kept.length === 0 ? geometry : { ...geometry, coordinates: kept };
}

/** Country features of a world file, companions merged; shared by browser and server. */
export function parseCountries(topo: Parameters<typeof feature>[0]): CountryFeature[] {
  const fc = feature(topo, topo.objects.countries) as unknown as { features: CountryFeature[] };
  // Dissolve id-less companion territories (Northern Cyprus,
  // Somaliland, …) into their country so outlines read as one landmass.
  const merged = mergedCompanionGeometries(topo as never);
  // Keep all features (incl. id-less ones like Kosovo) so the map has
  // no visual gaps; callers that need country matching filter by id.
  // Absorbed companions are dropped — their country now covers them.
  return fc.features
    .filter((f) => f.id != null || !COMPANION_FEATURE_NAMES.has(f.properties?.name ?? ""))
    .map((f) => {
      const replacement = f.id != null ? merged.get(String(f.id)) : undefined;
      return { ...f, geometry: dropInvertedIslets(replacement ?? f.geometry) };
    });
}

const caches: Partial<Record<Resolution, Promise<CountryFeature[]>>> = {};

export function loadCountries(res: Resolution = "50m"): Promise<CountryFeature[]> {
  if (!caches[res]) {
    const request = fetch(`/geo/countries-${res}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load ${res} country geometry (${response.status})`);
        return response.json();
      })
      .then(parseCountries);
    caches[res] = request.catch((error) => {
      delete caches[res];
      throw error;
    });
  }
  return caches[res]!;
}

export async function featuresByCcn3(res: Resolution = "50m"): Promise<Map<string, CountryFeature>> {
  const list = await loadCountries(res);
  const map = new Map<string, CountryFeature>();
  // Some numeric codes are shared (e.g. Australia + a tiny territory). Keep the
  // larger geometry so the main country is the one we quiz on.
  for (const f of list) {
    if (!f.id) continue;
    const id = String(f.id);
    const existing = map.get(id);
    if (!existing || geometryAreaScore(f.geometry) > geometryAreaScore(existing.geometry)) {
      map.set(id, f);
    }
  }
  return map;
}

/** Distance from a point to a country: 0 inside, otherwise to its nearest mapped border or coast point. */
export function distanceToCountryKm(geometry: GeoJSON.Geometry, at: [number, number]): number {
  if (geoContains(geometry, at)) return 0;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  let best = Infinity;
  for (const polygon of polygons) for (const position of polygon[0] ?? []) {
    best = Math.min(best, haversineKm(at, [position[0], position[1]]));
  }
  return best;
}

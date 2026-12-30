import { feature, mesh } from "topojson-client";
import type { GeometryCollection, GeometryObject, Topology } from "topojson-specification";
import type { Board } from "./boards";
import raw from "./map.json";

/** The map the boards are cut from; build-map.mjs writes it from the Natural Earth files in public/geo. */
type Atlas = Topology<{ countries: GeometryCollection; land: GeometryCollection; lakes: GeometryCollection }>;
const { lamps, topology } = raw as unknown as { lamps: Record<string, [number, number][]>; topology: Atlas };

const shapes = new Map(topology.objects.countries.geometries.map((geometry) => [String(geometry.id), geometry]));
const known = new Map<string, unknown>();
/** Every shape is unpacked once. */
function once<T>(key: string, make: () => T): T {
  if (!known.has(key)) known.set(key, make());
  return known.get(key) as T;
}

export const countryShape = (code: string): GeoJSON.Geometry => once(code, () => (feature(topology, shapes.get(code) as GeometryObject) as GeoJSON.Feature).geometry);
/** Everything that is land, without a line between the countries that have no lamp. */
export const landShape = (): GeoJSON.Geometry[] => once("land", () => feature(topology, topology.objects.land).features.map((item) => item.geometry));
export const lakeShapes = (): GeoJSON.Geometry[] => once("lakes", () => feature(topology, topology.objects.lakes).features.map((item) => item.geometry));
/** The line two countries share; empty if they do not touch. */
export const borderLine = (a: string, b: string): GeoJSON.MultiLineString => once([a, b].sort().join("|"), () => mesh(topology, { type: "GeometryCollection", geometries: [a, b].map((code) => shapes.get(code)!) }, (one, other) => one !== other));
/** Longitude and latitude of the lamps, in the order of the countries. */
export const lampsOf = (board: Board): readonly [number, number][] => lamps[board.id];

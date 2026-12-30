import { geoAzimuthalEqualArea, geoGraticule, geoPath, type GeoProjection } from "d3-geo";
import type { CountryFeature } from "@/lib/geo";
import { getCountryByCcn3 } from "@/data/countries";
import lakes from "./lakes.json";
import type { AtlasPage, Code, Spot } from "./pages";
import { boxOf, clash, drawRings, inside, ringArea, ringCentre, type Box, type Point, type Ring } from "./plane";

/** The map window of a page in pixels. */
export interface Size { width: number; height: number }

export interface Land {
  /** Three letters, or the name in the map data where the land has no entry of its own. */
  code: Code;
  rings: readonly Ring[];
  /** Largest part. */
  main: Ring;
  centre: Point;
  box: Box;
  area: number;
  d: string;
}

export interface Ground {
  page: AtlasPage;
  size: Size;
  project: (spot: Spot) => Point;
  invert: (point: Point) => Spot;
  /** Pixels per degree of latitude in the middle of the page. */
  scale: number;
  /** How many times as large as in the smallest window everything is drawn. */
  zoom: number;
  lands: readonly Land[];
  lakes: readonly Lake[];
  grid: string;
  /** Where the lines of the grid meet the frame, along the top, right, bottom and left edge. */
  ticks: readonly (readonly number[])[];
}

export interface Lake {
  id: string;
  ring: Ring;
  box: Box;
  d: string;
  /** Countries it lies in; the map data draw them as if there were no lake. */
  within: readonly Code[];
}

/** Land this far beyond the window is still drawn: the strokes along its cut edge must not show. */
const MARGIN = 14;
/** The same for a country that is moved, turned or shrunk, and may show parts that lay outside. */
const WIDE = 420;
/** Room between the frame and the outermost places of the page. */
const PAD = 5;
/** The smallest window the pages are designed for. */
export const SMALLEST: Size = { width: 320, height: 286 };

type Point2 = [number, number];
interface Ball { code: Code; feature: CountryFeature; centre: Point; radius: number }
let balls: { from: readonly CountryFeature[]; list: Ball[] } | null = null;
const RAD = Math.PI / 180;

function angle([lng1, lat1]: Spot, [lng2, lat2]: Spot): number {
  const cos = Math.sin(lat1 * RAD) * Math.sin(lat2 * RAD) + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lng1 - lng2) * RAD);
  return Math.acos(Math.min(1, Math.max(-1, cos))) / RAD;
}

/** A rough circle around every part of the world file, so that a page only projects what can be on it. */
function ballsOf(world: readonly CountryFeature[]): Ball[] {
  if (balls?.from === world) return balls.list;
  const list = world.flatMap((feature) => {
    const { geometry } = feature;
    const parts = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    const code = getCountryByCcn3(feature.id ?? "")?.cca3 ?? feature.properties.name;
    return parts.map((part): Ball => {
      let x = 0, y = 0, z = 0;
      for (const [lng, lat] of part[0]) { x += Math.cos(lat * RAD) * Math.cos(lng * RAD); y += Math.cos(lat * RAD) * Math.sin(lng * RAD); z += Math.sin(lat * RAD); }
      const centre: Point = [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];
      const radius = part[0].reduce((most, at) => Math.max(most, angle(centre, [at[0], at[1]])), 0);
      return { code, centre, radius, feature: { ...feature, geometry: { type: "Polygon", coordinates: part } } };
    });
  });
  balls = { from: world, list };
  return list;
}

/** Projects a shape and keeps its outlines as points; points closer than half a pixel are merged. */
function outlines(object: GeoJSON.Geometry, projection: GeoProjection): Ring[] {
  const rings: Point[][] = [];
  let ring: Point[] = [];
  geoPath(projection, {
    beginPath() {}, arc() {},
    moveTo(x, y) { ring = [[x, y]]; rings.push(ring); },
    lineTo(x, y) { const last = ring[ring.length - 1]; if (Math.hypot(x - last[0], y - last[1]) > 0.55) ring.push([x, y]); },
    closePath() {},
  })(object);
  return rings.filter((one) => one.length > 2);
}

function landFrom(code: Code, rings: readonly Ring[]): Land {
  const main = rings.reduce((best, ring) => (Math.abs(ringArea(ring)) > Math.abs(ringArea(best)) ? ring : best));
  return { code, rings, main, centre: ringCentre(main), box: boxOf(rings), area: Math.abs(rings.reduce((sum, ring) => sum + ringArea(ring), 0)), d: drawRings(rings) };
}

/** Positions along one edge of the window where a degree line with a number divisible by `step` runs out. */
function crossings(length: number, degree: (at: number) => number, step: number): number[] {
  const found: number[] = [];
  let last = Math.floor(degree(0) / step);
  for (let at = 1; at <= length; at++) {
    const next = Math.floor(degree(at) / step);
    if (next !== last && Math.abs(next - last) < 180 / step) found.push(at);
    last = next;
  }
  return found;
}

/** Equal in area, so that a country that looks too large is too large. */
function projectionOf(page: AtlasPage, { width, height }: Size) {
  const core = { type: "MultiPoint" as const, coordinates: page.core.map(([lng, lat]) => [lng, lat]) };
  const projection = geoAzimuthalEqualArea().rotate([-page.centre[0], -page.centre[1]]).precision(0).fitExtent([[PAD, PAD], [width - PAD, height - PAD]], core);
  const project = ([lng, lat]: Spot): Point => projection([lng, lat]) ?? [NaN, NaN];
  const [x0, y0, x1, y1] = boxOf([page.core.map(project)]), [leanX, leanY] = page.lean ?? [0.5, 0.5], [tx, ty] = projection.translate();
  projection.translate([tx + PAD + (width - 2 * PAD - x1 + x0) * leanX - x0, ty + PAD + (height - 2 * PAD - y1 + y0) * leanY - y0]);
  return { projection, project };
}

const zoomOf = (page: AtlasPage, size: Size) => projectionOf(page, size).projection.scale() / projectionOf(page, SMALLEST).projection.scale();

/** Size of the writing: 12 pixels in the smallest window, growing more slowly than the map, so that names only gain room. */
export const fontOf = (page: AtlasPage, size: Size): number => Math.min(18, Math.max(12, Math.round(24 * Math.sqrt(zoomOf(page, size))) / 2));

/** Height of a capital letter and of its foot above the end of the line, in parts of the size; strength of the frame in units; free paper above and below the heading. */
const CAPITAL = 0.7, FOOT = 0.1, FRAME = 5.65, FREE = 5.6;
/**
 * The paper around the map, the same on every page: strength of the frame, size of the heading and
 * how far down it starts, and what is left free above the map and on its other sides. The heading
 * keeps the same distance from the frame as from the edge, enough for the tails of its letters.
 */
export function paperOf({ width }: Size): { unit: number; heading: number; above: number; head: number; rim: number } {
  const unit = Math.min(1.5, Math.max(1, width / 620)), heading = 16 * unit;
  return { unit, heading, above: FREE - (1 - CAPITAL - FOOT) * heading, head: Math.round(2 * FREE + CAPITAL * heading + FRAME * unit), rim: Math.round(12 * unit) };
}

export function groundOf(page: AtlasPage, size: Size, world: readonly CountryFeature[], whole: readonly Code[] = []): Ground {
  const { width, height } = size, { projection, project } = projectionOf(page, size);
  const narrow = [[-MARGIN, -MARGIN], [width + MARGIN, height + MARGIN]] as [Point2, Point2], broad = [[-WIDE, -WIDE], [width + WIDE, height + WIDE]] as [Point2, Point2];
  projection.clipExtent(narrow);

  const window: Box = [0, 0, width, height];
  const invert = (point: Point): Spot => { const at = projection.invert?.([point[0], point[1]]) ?? page.centre; return [at[0], at[1]]; };
  const middle = invert([width / 2, height / 2]);
  const reach = Math.max(...[[-MARGIN, -MARGIN], [width + MARGIN, -MARGIN], [-MARGIN, height + MARGIN], [width + MARGIN, height + MARGIN]].map(([x, y]) => angle(middle, invert([x, y]))));
  const found = new Map<Code, Ring[]>();
  for (const { code, feature, centre, radius } of ballsOf(world)) {
    const all = whole.includes(code);
    if (angle(centre, middle) > radius + (all ? 60 : reach)) continue;
    const rings = outlines(feature.geometry, all ? projection.clipExtent(broad) : projection.clipExtent(narrow));
    if (rings.length) found.set(code, [...(found.get(code) ?? []), ...rings]);
  }
  const lands = [...found].map(([code, rings]) => landFrom(code, rings)).filter((land) => clash(land.box, window));
  projection.clipExtent(narrow);
  const water = Object.entries(lakes as unknown as Record<string, Spot[]>).flatMap(([id, coast]): Lake[] => {
    if (angle(coast[0], middle) > reach + 6) return [];
    const ring = coast.map(project), box = boxOf([ring]);
    if (!clash(box, window) || Math.max(box[2] - box[0], box[3] - box[1]) <= 3) return [];
    return [{ id, ring, box, d: drawRings([ring]), within: lands.filter((land) => clash(land.box, box) && ring.some((point) => inside(land.rings, point))).map((land) => land.code) }];
  });
  const step = page.core.reduce((most, a) => Math.max(most, ...page.core.map((b) => angle(a, b))), 0) > 45 ? 20 : 10;
  const lng = (point: Point) => ((invert(point)[0] - page.centre[0] + 540) % 360) + page.centre[0], lat = (point: Point) => invert(point)[1];
  const ticks = [crossings(width, (x) => lng([x, 0]), step / 2), crossings(height, (y) => lat([width, y]), step / 2), crossings(width, (x) => lng([x, height]), step / 2), crossings(height, (y) => lat([0, y]), step / 2)];
  const grid = geoPath(projection.precision(0.4))(geoGraticule().step([step, step]).extent([[-180, -85], [180, 85.1]])()) ?? "";
  return { page, size, project, invert, scale: projection.scale() * RAD, zoom: zoomOf(page, size), lands, lakes: water, grid, ticks };
}

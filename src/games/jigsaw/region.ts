import { geoAzimuthalEqualArea, geoDistance, geoGraticule, geoMercator, geoPath, type GeoContext, type GeoProjection } from "d3-geo";
import type { CountryFeature } from "@/lib/geo";
import { geometryAreaScore, prepareOutlineGeometry } from "@/lib/geometry";

/**
 * A window on the real map around one country, in screen pixels: that country in
 * the middle, its neighbours large enough to recognise, everything else as
 * surroundings. For the games that are played on a neighbourhood.
 */

export type Spot = [number, number];
export type Box = [Spot, Spot];

export interface World {
  list: readonly CountryFeature[];
  byId: ReadonlyMap<string, CountryFeature>;
}

export interface RegionShape {
  /** Numeric country code; null for areas without one (Kosovo). */
  ccn3: string | null;
  d: string;
  rings: Spot[][];
  /** Visible part. */
  box: Box;
}

export interface RegionView {
  width: number;
  height: number;
  shapes: RegionShape[];
  byId: ReadonlyMap<string, RegionShape>;
  /** Lines of latitude and longitude. */
  grid: string;
  /** The complete outline at the scale of the map, also where it runs out of the window. */
  whole: (ccn3: string) => Pick<RegionShape, "d" | "box" | "rings"> | null;
  project: (at: readonly [number, number]) => Spot | null;
  kmPerPx: number;
}

export interface RegionOptions {
  width: number;
  height: number;
  /** Room kept free for controls. */
  inset?: { top?: number; right?: number; bottom?: number; left?: number };
  /** Countries that must be visible besides the middle one. */
  around?: readonly string[];
  /** Neighbours up to this many times the size of the middle country are shown whole, larger ones in part. */
  whole?: number;
  /** How far the window reaches into larger neighbours, in sizes of the middle country. */
  reach?: number;
  /** Mercator matches the outlines of the silhouette games. */
  mercator?: boolean;
}

const EARTH_KM = 6371;
const RAD = Math.PI / 180;
/** Even Vatican City gets this much of its surroundings on every side. */
const MIN_REACH_KM = 130;
/** Shapes are cut this far outside the window, so that no cut edge shows. */
const BLEED = 24;

/** Several features can share a code (Australia and a small territory): the larger one counts. */
export function indexWorld(list: readonly CountryFeature[]): World {
  const byId = new Map<string, CountryFeature>();
  for (const feature of list) {
    if (!feature.id) continue;
    const id = String(feature.id), other = byId.get(id);
    if (!other || geometryAreaScore(feature.geometry) > geometryAreaScore(other.geometry)) byId.set(id, feature);
  }
  return { list, byId };
}

interface Part { polygon: GeoJSON.Position[][]; at: Spot; reach: number }
const partCache = new WeakMap<CountryFeature, Part[]>();

/** The islands and mainland of a feature, each with a circle around it, to skip what lies far away. */
function partsOf(feature: CountryFeature): Part[] {
  const known = partCache.get(feature);
  if (known) return known;
  const { geometry } = feature;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
  const parts = polygons.map((polygon) => {
    const points = polygon[0].map(([lng, lat]) => {
      const c = Math.cos(lat * RAD);
      return [c * Math.cos(lng * RAD), c * Math.sin(lng * RAD), Math.sin(lat * RAD)];
    });
    let x = 0, y = 0, z = 0;
    for (const point of points) { x += point[0]; y += point[1]; z += point[2]; }
    const length = Math.hypot(x, y, z) || 1;
    x /= length; y /= length; z /= length;
    let nearest = 1;
    for (const point of points) nearest = Math.min(nearest, point[0] * x + point[1] * y + point[2] * z);
    return { polygon, at: [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD] as Spot, reach: Math.acos(Math.max(-1, nearest)) };
  });
  partCache.set(feature, parts);
  return parts;
}

/** Collects the projected and clipped rings instead of drawing them. */
class RingSink implements GeoContext {
  rings: Spot[][] = [];
  beginPath() { /* Every ring starts with moveTo. */ }
  closePath() { /* Rings are closed by definition. */ }
  arc() { /* No points. */ }
  moveTo(x: number, y: number) { this.rings.push([[x, y]]); }
  lineTo(x: number, y: number) { this.rings[this.rings.length - 1].push([x, y]); }
}

/** Drops points closer together than `gap`. */
function thin(ring: Spot[], gap: number): Spot[] {
  let last = ring[0];
  const kept = ring.filter((point, index) => {
    if (index && (point[0] - last[0]) ** 2 + (point[1] - last[1]) ** 2 < gap * gap) return false;
    last = point;
    return true;
  });
  return kept.length > 3 ? kept : ring;
}

/** Leaves out what cannot be seen at this size: thousands of coast points and islands smaller than a pixel. */
function simplify(rings: Spot[][], gap: number, speck: number): Spot[][] {
  if (sizeOf(boxOf(rings)) < 40) return rings.map((ring) => (ring.length > 60 ? thin(ring, gap * 0.6) : ring));
  const seen = rings.filter((ring) => sizeOf(boxOf([ring])) >= speck);
  return (seen.length ? seen : rings).map((ring) => (ring.length > 8 ? thin(ring, gap) : ring));
}

export function ringsOf(geometry: GeoJSON.Geometry, projection: GeoProjection): Spot[][] {
  const sink = new RingSink();
  geoPath(projection, sink)(geometry);
  return simplify(sink.rings.filter((ring) => ring.length > 2), 0.55, 1.2);
}

const tenth = (value: number) => Math.round(value * 10) / 10;
export const ringsToPath = (rings: readonly Spot[][]) =>
  rings.map((ring) => `M${ring.map(([x, y]) => `${tenth(x)},${tenth(y)}`).join("L")}Z`).join("");

export function boxOf(rings: readonly Spot[][]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) for (const [x, y] of ring) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [[x0, y0], [x1, y1]];
}

export const sizeOf = ([[x0, y0], [x1, y1]]: Box) => Math.max(x1 - x0, y1 - y0);
export const middleOf = ([[x0, y0], [x1, y1]]: Box): Spot => [(x0 + x1) / 2, (y0 + y1) / 2];

/** The part of the map that shows the middle country and its neighbours, before scaling to the screen. */
function windowBox(home: Box, neighbours: readonly Box[], whole: number, reach: number): Box {
  const span = sizeOf(home);
  const far = Math.max(span * reach, MIN_REACH_KM / EARTH_KM);
  let [[x0, y0], [x1, y1]] = home;
  for (const box of neighbours) {
    const large = sizeOf(box) > Math.max(span, MIN_REACH_KM / EARTH_KM) * whole;
    x0 = Math.min(x0, large ? Math.max(box[0][0], home[0][0] - far) : box[0][0]);
    y0 = Math.min(y0, large ? Math.max(box[0][1], home[0][1] - far) : box[0][1]);
    x1 = Math.max(x1, large ? Math.min(box[1][0], home[1][0] + far) : box[1][0]);
    y1 = Math.max(y1, large ? Math.min(box[1][1], home[1][1] + far) : box[1][1]);
  }
  return [[x0, y0], [x1, y1]];
}

export function regionView(world: World, middle: string, { width, height, inset = {}, around = [], whole: wholeUpTo = 2.6, reach = 1.1, mercator = false }: RegionOptions): RegionView | null {
  const home = world.byId.get(middle);
  if (!home || width < 40 || height < 40) return null;
  const outline = prepareOutlineGeometry(home.geometry);
  const [lng, lat] = partsOf({ ...home, geometry: outline }).reduce((best, part) => (part.reach > best.reach ? part : best)).at;
  const base = () => (mercator ? geoMercator().rotate([-lng, 0]) : geoAzimuthalEqualArea().rotate([-lng, -lat]));
  // Unit scale: distances are radians, so sizes in kilometres can be compared.
  const flat = geoPath(base().scale(1).translate([0, 0]));
  const stretch = mercator ? 1 / Math.max(0.1, Math.cos(lat * RAD)) : 1;
  const boxes = around.flatMap((id) => {
    const feature = world.byId.get(id);
    return feature ? [flat.bounds(prepareOutlineGeometry(feature.geometry)) as Box] : [];
  });
  const [[x0, y0], [x1, y1]] = windowBox(flat.bounds(outline) as Box, boxes, wholeUpTo, reach);
  const { top = 0, right = 0, bottom = 0, left = 0 } = inset;
  const roomX = Math.max(40, width - left - right), roomY = Math.max(40, height - top - bottom);
  const scale = Math.min(roomX / Math.max(1e-6, x1 - x0), roomY / Math.max(1e-6, y1 - y0));
  const placed = () => base().scale(scale).translate([left + roomX / 2 - (scale * (x0 + x1)) / 2, top + roomY / 2 - (scale * (y0 + y1)) / 2]);
  const projection = placed().clipExtent([[-BLEED, -BLEED], [width + BLEED, height + BLEED]]);

  // Only what can be seen is projected: the rest of the world is thousands of points.
  const corners: Spot[] = [[0, 0], [width, 0], [0, height], [width, height], [width / 2, 0], [width / 2, height], [0, height / 2], [width, height / 2]];
  const centre = (projection.invert?.([width / 2, height / 2]) ?? [lng, lat]) as Spot;
  const sight = Math.max(...corners.map((corner) => {
    const at = projection.invert?.(corner);
    return at && at.every(Number.isFinite) ? geoDistance(centre, at) : Math.PI;
  })) + 0.02;
  const shapes: RegionShape[] = [];
  const byId = new Map<string, RegionShape>();
  for (const feature of world.list) {
    const near = partsOf(feature).filter((part) => geoDistance(centre, part.at) - part.reach < sight);
    if (!near.length) continue;
    const rings = ringsOf({ type: "MultiPolygon", coordinates: near.map((part) => part.polygon) }, projection);
    if (!rings.length) continue;
    const ccn3 = feature.id ? String(feature.id) : null;
    const shape: RegionShape = { ccn3, d: ringsToPath(rings), rings, box: boxOf(rings) };
    shapes.push(shape);
    if (ccn3 && (!byId.has(ccn3) || world.byId.get(ccn3) === feature)) byId.set(ccn3, shape);
  }
  const wholes = new Map<string, Pick<RegionShape, "d" | "box" | "rings">>();
  const whole = (ccn3: string) => {
    const feature = world.byId.get(ccn3);
    if (!feature) return null;
    const known = wholes.get(ccn3);
    if (known) return known;
    const rings = ringsOf(prepareOutlineGeometry(feature.geometry), placed());
    const shape = { d: ringsToPath(rings), box: boxOf(rings), rings };
    wholes.set(ccn3, shape);
    return shape;
  };
  const degrees = sight / RAD;
  const step = degrees < 3 ? 1 : degrees < 7 ? 2 : degrees < 18 ? 5 : 10;
  // Only the lines near the window: a whole globe of them would cost more than all the countries.
  const lines = geoGraticule().step([step, step]);
  if (degrees < 30 && Math.abs(centre[1]) < 50) {
    const round = (value: number, up: boolean) => (up ? Math.ceil(value / step) : Math.floor(value / step)) * step;
    const across = Math.min(170, (degrees * 1.6) / Math.cos(centre[1] * RAD));
    const area: [Spot, Spot] = [[round(centre[0] - across, false), Math.max(-80, round(centre[1] - degrees, false))], [round(centre[0] + across, true), Math.min(80, round(centre[1] + degrees, true))]];
    lines.extent(area);
  }
  return {
    width, height, shapes, byId, whole,
    grid: geoPath(projection)(lines()) ?? "",
    project: (at) => projection([at[0], at[1]]) as Spot | null,
    kmPerPx: EARTH_KM / scale / stretch,
  };
}

/** Even-odd test over all rings, so lakes and enclaves are holes. */
export function insideRings(rings: readonly Spot[][], [px, py]: Spot): boolean {
  let inside = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance to the nearest edge, inside or outside. */
export function edgeDistance(rings: readonly Spot[][], [px, py]: Spot): number {
  let best = Infinity;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
    best = Math.min(best, (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2);
  }
  return Math.sqrt(best);
}

/** Zero inside the shape, otherwise the way to its edge. */
export const distanceTo = (rings: readonly Spot[][], point: Spot) => (insideRings(rings, point) ? 0 : edgeDistance(rings, point));

export const ringArea = (ring: readonly Spot[]) => {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(sum / 2);
};

/** The visible point of a shape with the most room around it: the place for its flag, name or number. */
export function widestSpot(shape: Pick<RegionShape, "rings">, width: number, height: number, margin = 10): { at: Spot; room: number } {
  const rings = simplify(shape.rings, 2.5, 5);
  const main = rings.reduce((best, ring) => (ringArea(ring) > ringArea(best) ? ring : best));
  const [[bx0, by0], [bx1, by1]] = boxOf([main]);
  const x0 = Math.max(margin, bx0), y0 = Math.max(margin, by0), x1 = Math.min(width - margin, bx1), y1 = Math.min(height - margin, by1);
  const middle = middleOf([[bx0, by0], [bx1, by1]]);
  let best: { at: Spot; room: number } = { at: [Math.max(margin, Math.min(width - margin, middle[0])), Math.max(margin, Math.min(height - margin, middle[1]))], room: -1 };
  if (x1 <= x0 || y1 <= y0) return { ...best, room: 0 };
  const roomAt = (at: Spot) => (insideRings(rings, at)
    ? Math.min(edgeDistance(rings, at), at[0] - margin + 8, width - margin + 8 - at[0], at[1] - margin + 8, height - margin + 8 - at[1]) : -1);
  let step = Math.max(x1 - x0, y1 - y0) / 14;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) {
    const room = roomAt([x, y]);
    if (room > best.room) best = { at: [x, y], room };
  }
  for (let round = 0; round < 3 && best.room > 0; round++) {
    step /= 2.5;
    const [cx, cy] = best.at;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const at: Spot = [cx + i * step, cy + j * step], room = roomAt(at);
      if (room > best.room) best = { at, room };
    }
  }
  return { at: best.at, room: Math.max(0, best.room) };
}

/** Moves marks apart until they no longer cover each other, as little as possible and never out of the window. */
export function spread(spots: readonly Spot[], { gap, width, height, margin, top = margin, bottom = margin }: { gap: number; width: number; height: number; margin: number; top?: number; bottom?: number }): Spot[] {
  const out = spots.map(([x, y]): Spot => [x, y]);
  const clamp = (spot: Spot) => {
    spot[0] = Math.max(margin, Math.min(width - margin, spot[0]));
    spot[1] = Math.max(top, Math.min(height - bottom, spot[1]));
  };
  out.forEach(clamp);
  for (let round = 0; round < 260; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const distance = Math.hypot(dx, dy);
      if (distance >= gap - 0.5) continue;
      if (distance < 0.01) { dx = (j - i) % 2 ? 1 : -1; dy = 0.6; }
      const length = Math.hypot(dx, dy), push = (gap - distance) / 2 / length;
      a[0] -= dx * push; a[1] -= dy * push; b[0] += dx * push; b[1] += dy * push;
      clamp(a); clamp(b);
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

/** Where to draw a flag so that it covers a box: cropped as little as possible, stretched at most by `give`. */
export function coverBox([[x0, y0], [x1, y1]]: Box, ratio: number, give = 1.7): { x: number; y: number; width: number; height: number } {
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
  const width = Math.max(w, Math.max(w, h * ratio) / give), height = Math.max(h, Math.max(w, h * ratio) / ratio / give);
  return { x: (x0 + x1 - width) / 2, y: (y0 + y1 - height) / 2, width, height };
}

export interface LabelBox { at: Spot; width: number; height: number }

/** Shifts name labels, mostly up or down, until none covers another; all of them stay in the window. */
export function placeLabels(labels: readonly LabelBox[], width: number, height: number, margin = 6): Spot[] {
  const out = labels.map(({ at }): Spot => [at[0], at[1]]);
  const clamp = (i: number) => {
    const w = labels[i].width / 2 + margin, h = labels[i].height / 2 + margin;
    out[i][0] = Math.max(w, Math.min(Math.max(w, width - w), out[i][0]));
    out[i][1] = Math.max(h, Math.min(Math.max(h, height - h), out[i][1]));
  };
  out.forEach((_, i) => clamp(i));
  for (let round = 0; round < 200; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const overX = (labels[i].width + labels[j].width) / 2 + 3 - Math.abs(out[i][0] - out[j][0]);
      const overY = (labels[i].height + labels[j].height) / 2 + 2 - Math.abs(out[i][1] - out[j][1]);
      if (overX <= 0.5 || overY <= 0.5) continue;
      const sideways = overX < overY && round < 120, axis = sideways ? 0 : 1, by = (sideways ? overX : overY) / 2 + 0.3;
      const sign = out[i][axis] === out[j][axis] ? (i < j ? -1 : 1) : Math.sign(out[i][axis] - out[j][axis]);
      out[i][axis] += sign * by; out[j][axis] -= sign * by;
      clamp(i); clamp(j);
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

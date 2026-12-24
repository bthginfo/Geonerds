import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { edgeDistance, insideRings, regionView, ringArea, ringsToPath, spread, type RegionView, type Spot, type World } from "@/games/jigsaw/region";
import type { Point } from "@/lib/draw-score";
import { geometryAreaScore, largestPolygonGeometry } from "@/lib/geometry";
import type { Country, Difficulty } from "@/lib/types";
import { boxOf, paperScale, SHEET, type Box } from "./sketch";

/** One country on the drawing paper: its real outline, the map around it and the scale. */
export interface SheetView {
  country: Country;
  view: RegionView;
  /** Outer line of the main landmass; the drawing is compared with it. */
  ring: Point[];
  /** The same as a path, with enclaves cut out. */
  outline: string;
  box: Box;
  /** Neighbours by land with a free place for their flag. */
  neighbours: { country: Country; at: Spot; early: boolean }[];
  squares: { km: number; size: number };
  /** Islands or exclaves were left out. */
  mainlandOnly: boolean;
  /** From the northernmost to the southernmost point. */
  northSouthKm: number;
}

/** Below this share the largest part does not stand for the country: nobody would draw Honshu for Japan. */
const MAIN_SHARE = 0.74;
/** Vatican City or Nauru have an outline nobody can know. */
const MIN_AREA_KM2 = 460;
/** Fewer points than this look like a polygon on the large sheet. */
const ENOUGH_POINTS = 130;

const mainOf = (world: World, country: Country) => {
  const feature = country.ccn3 ? world.byId.get(String(country.ccn3)) : undefined;
  const main = feature && largestPolygonGeometry(feature.geometry);
  return feature && main ? { feature, main } : null;
};
export const mainShare = (world: World, country: Country) => {
  const found = mainOf(world, country);
  return found ? geometryAreaScore(found.main) / geometryAreaScore(found.feature.geometry) : 0;
};

/** Countries whose outline can be drawn in one line. */
export const drawable = (world: World, pool: readonly Country[] = COUNTRIES) => pool.filter((country) => country.area >= MIN_AREA_KM2 && mainShare(world, country) >= MAIN_SHARE);
/** Small countries need the detailed world file. */
export const needsDetail = (world: World, country: Country) => (mainOf(world, country)?.main.coordinates[0].length ?? 0) < ENOUGH_POINTS;

/** Kept free for the compass and the scale. */
const CORNERS: readonly Box[] = [[[302, 0], [360, 58]], [[0, 314], [112, 360]]];
const inBox = ([x, y]: Spot, [[x0, y0], [x1, y1]]: Box) => x > x0 && x < x1 && y > y0 && y < y1;

/** A flag does not need every bay: a tenth of the points is enough to find its place. */
function rough(rings: readonly Spot[][]): Spot[][] {
  return rings.flatMap((ring) => {
    if (ring.length < 24) return [ring];
    let last = ring[0];
    const kept = ring.filter((point, i) => { if (i && Math.hypot(point[0] - last[0], point[1] - last[1]) < 4) return false; last = point; return true; });
    return kept.length > 3 ? [kept] : [];
  });
}

/** The most open point of a country on the sheet, outside the given boxes. */
function openSpot(rings: readonly Spot[][], avoid: readonly Box[]): { at: Spot; room: number } | null {
  let best: { at: Spot; room: number } | null = null;
  for (let x = 17; x <= SHEET - 17; x += 9) for (let y = 14; y <= SHEET - 14; y += 9) {
    const at: Spot = [x, y];
    if (avoid.some((box) => inBox(at, box)) || !insideRings(rings, at)) continue;
    const room = Math.min(edgeDistance(rings, at), x, y, SHEET - x, SHEET - y);
    if (!best || room > best.room) best = { at, room };
  }
  return best;
}

const grown = ([[x0, y0], [x1, y1]]: Box, by: number): Box => [[x0 - by, y0 - by], [x1 + by, y1 + by]];

/** `fine` replaces the light world file for small countries, but only what is near is projected. */
export function sheetView(world: World, country: Country, difficulty: Difficulty, fine?: World | null): SheetView | null {
  const margin = difficulty === "easy" ? 54 : 34;
  const build = (from: World, list = from.list) => {
    const found = mainOf(from, country), id = String(country.ccn3);
    if (!found) return null;
    const local: World = { list, byId: new Map(from.byId).set(id, { ...found.feature, geometry: found.main }) };
    const view = regionView(local, id, { width: SHEET, height: SHEET, inset: { top: margin, right: margin, bottom: margin, left: margin }, mercator: true });
    const whole = view?.whole(id);
    return view && whole?.rings.length ? { view, whole, main: found.main } : null;
  };
  let sheet = build(world);
  if (sheet && fine && needsDetail(world, country)) {
    const near = new Set([...sheet.view.byId.keys(), String(country.ccn3)]);
    sheet = build(fine, fine.list.filter((feature) => !feature.id || near.has(String(feature.id)))) ?? sheet;
  }
  if (!sheet) return null;
  const { view, whole, main } = sheet;
  const ring = whole.rings.reduce((best, entry) => (ringArea(entry) > ringArea(best) ? entry : best)), box = boxOf(ring);
  const land = country.borders.flatMap((code) => {
    const neighbour = getCountryByCca3(code), shape = neighbour && view.byId.get(String(neighbour.ccn3));
    if (!neighbour || !shape) return [];
    // On easy the flag stands outside the blank middle from the start.
    const rings = rough(shape.rings);
    const outside = openSpot(rings, [...CORNERS, grown(box, 19)]), any = outside && outside.room > 3 ? outside : openSpot(rings, CORNERS);
    return any ? [{ country: neighbour, at: any.at, early: any === outside }] : [];
  });
  const spots = spread(land.map((entry) => entry.at), { gap: 32, width: SHEET, height: SHEET, margin: 17 });
  const lat = main.coordinates[0].map((point) => point[1]);
  return {
    country, view, ring, outline: ringsToPath(whole.rings), box,
    neighbours: land.map((entry, i) => ({ ...entry, at: spots[i] })),
    squares: paperScale(view.kmPerPx),
    mainlandOnly: mainShare(world, country) < 0.985,
    northSouthKm: (Math.max(...lat) - Math.min(...lat)) * 111.2,
  };
}

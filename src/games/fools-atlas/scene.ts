import type { Locale } from "@/lib/types";
import { getCountryByCca3 } from "@/data/countries";
import ratios from "@/data/flag-ratios.json";
import type { Ground, Land } from "./ground";
import { ISLANDS, islandRing } from "./islands";
import { CITIES, LINES, SEAS, TITLES, capitalName, islandName, printedName } from "./names";
import { textWidth } from "./measure";
import type { Code, LineId, Side, Spot } from "./pages";
import { PLACES } from "./places";
import { STILL, apply, boxAt, boxOf, clash, grow, inside, middle, nearestOn, ringArea, turnAbout, type Box, type Point, type Ring, type Turn } from "./plane";
import type { Layer, Prank } from "./pranks";

/** A value as the prank shows it and as it ought to be. */
export interface Both<T> { wrong: T; right: T }
const same = <T,>(value: T): Both<T> => ({ wrong: value, right: value });

interface Mark {
  /** Number of the prank that changes it, or -1. */
  by: number;
  shown: Both<boolean>;
}
export interface TextMark extends Mark { lines: Both<readonly string[]>; at: Both<Point>; angle: Both<number> }
export interface NameMark extends TextMark { code: Code }
export interface CapitalMark extends TextMark { code: Code; star: Both<Point> }
export interface FlagMark extends Mark { code: Code; flag: string; at: Both<Point>; width: number; height: number }
export interface SeaMark extends TextMark { id: string }
export interface LineMark extends TextMark { id: LineId; path: Both<Ring> }
export interface CompassMark extends Mark { at: Point; radius: number; angle: Both<number>; letters: Both<readonly string[]> }
export interface TitleMark extends Mark { text: Both<string> }
/** A country that a prank touches; all others belong to the ground. */
export interface Actor extends Mark { land: Land; turn: Both<Turn>; copy: boolean }
export interface IslandMark extends Mark { id: string; ring: Ring; at: Point; name: readonly string[]; nameAt: Point }

export interface Scene {
  ground: Ground;
  locale: Locale;
  /** Size of the writing in pixels. */
  font: number;
  pranks: readonly Prank[];
  actors: readonly Actor[];
  names: readonly NameMark[];
  capitals: readonly CapitalMark[];
  flags: readonly FlagMark[];
  seas: readonly SeaMark[];
  lines: readonly LineMark[];
  compass: CompassMark;
  title: TitleMark;
  islands: readonly IslandMark[];
}

export const LINE_HEIGHT = 1.02;
/** Room a text takes, a little less high than its line because most names have no accents above the capitals. */
export function textBox(lines: readonly string[], at: Point, font: number): Box {
  return boxAt(at, Math.max(...lines.map((line) => textWidth(line, font))) + 2, font * (0.86 + LINE_HEIGHT * (lines.length - 1)));
}

export const starRadius = (font: number) => font * 0.4;
export const compassRadius = (font: number) => font * 1.95;

const COMPASS: Record<Locale, readonly string[]> = { en: ["N", "E", "S", "W"], de: ["N", "O", "S", "W"] };

export interface SceneInput { ground: Ground; font: number; locale: Locale; layer: Layer; pranks: readonly Prank[]; capitals: ReadonlyMap<Code, Spot> }

/** The name of a parallel stands on it like on a line of writing. */
export function labelAlong(project: Ground["project"], font: number, lat: number, lng: number): { at: Point; angle: number } {
  const [x, y] = project([lng, lat]), [ax, ay] = project([lng - 1, lat]), [bx, by] = project([lng + 1, lat]), angle = Math.atan2(by - ay, bx - ax), lift = font * 0.62;
  return { at: [x + Math.sin(angle) * lift, y - Math.cos(angle) * lift], angle: (angle * 180) / Math.PI };
}

/** Everything on a page, wrong and right, before the finishing touches in tidy.ts. */
export function composeScene({ ground, font, locale, layer, pranks, capitals }: SceneInput): Scene {
  const { page, project, lands } = ground, set = PLACES[page.id];
  const landOf = (code: Code) => lands.find((land) => land.code === code);

  // Countries: how the prank bends them, and everything that goes with them.
  const turns = new Map<Code, { by: number; turn: Turn; hidden: boolean }>();
  const actors: Actor[] = [];
  pranks.forEach((prank, by) => {
    if (prank.kind !== "flipped" && prank.kind !== "size" && prank.kind !== "missing" && prank.kind !== "twin" && prank.kind !== "moved") return;
    const land = landOf(prank.code);
    if (!land) return;
    const shift = (to: Spot): Turn => { const [x, y] = project(to); return { ...STILL, e: x - land.centre[0], f: y - land.centre[1] }; };
    // The larger islands turn along with the mainland, small ones far off do not move the pivot.
    const pivot = middle(boxOf(land.rings.filter((ring) => Math.abs(ringArea(ring)) > 0.05 * Math.abs(ringArea(land.main)))));
    const turn = prank.kind === "flipped" ? turnAbout(pivot, prank.how === "mirrored" ? { sx: -1, sy: 1 } : { angle: 180 })
      : prank.kind === "size" ? turnAbout(land.centre, { sx: Math.sqrt(prank.times) })
        : prank.kind === "missing" ? STILL : shift(prank.to);
    const copy = prank.kind === "twin", hidden = prank.kind === "missing";
    actors.push({ by, land, copy, turn: { wrong: turn, right: STILL }, shown: { wrong: !hidden, right: !copy } });
    if (!copy) turns.set(prank.code, { by, turn, hidden });
  });
  const bent = (code: Code, at: Point): { by: number; at: Both<Point>; shown: Both<boolean> } => {
    const change = turns.get(code);
    return change ? { by: change.by, at: { wrong: apply(change.turn, at), right: at }, shown: { wrong: !change.hidden, right: true } } : { by: -1, at: same(at), shown: same(true) };
  };

  // Names. A name goes with its country; where it would cover most of it, it steps down to the shore.
  const places = new Map(page.names.flatMap((code) => {
    const land = landOf(code), at = project((layer === "capitals" ? set.seats : set.names)[code]);
    if (!land) return [];
    if (inside(land.rings, at)) return [[code, at] as const];
    // A name beside its country keeps its distance in letters, not in kilometres, however large the map is drawn.
    const shore = nearestOn(land.rings, at), closer = Math.min(1, font / 12 / ground.zoom);
    return [[code, [shore[0] + (at[0] - shore[0]) * closer, shore[1] + (at[1] - shore[1]) * closer] as Point] as const];
  }));
  const names: NameMark[] = [...places].map(([code, at]) => {
    const lines = printedName(code, locale), land = landOf(code), change = bent(code, at);
    if (land && inside(land.rings, at) && pranks.some((prank) => prank.kind === "size" && prank.code === code)) {
      const [left, high, right, low] = boxOf([land.main.map((point) => apply(turns.get(code)?.turn ?? STILL, point))]), [x0, y0, x1, y1] = textBox(lines, at, font);
      if (right - left > land.box[2] - land.box[0]) change.at = same(at);
      else if ((x1 - x0) * 1.3 > right - left || (y1 - y0) * 3 > low - high) {
        // Too small for its name now: the name steps below the shore, or above it at the lower edge of the page.
        const step = font * (0.75 + (lines.length - 1) * 0.5), fits = low + step + (y1 - y0) / 2 < ground.size.height - 2;
        change.at = { wrong: [land.centre[0], fits ? low + step : high - step], right: at };
      }
    }
    return { code, lines: same(lines), angle: same(0), ...change };
  });
  pranks.forEach((prank, by) => {
    if (prank.kind === "twin") {
      const own = places.get(prank.code), copy = actors.find((actor) => actor.by === by);
      if (own && copy) names.push({ code: prank.code, by, lines: same(printedName(prank.code, locale)), angle: same(0), at: { wrong: apply(copy.turn.wrong, own), right: own }, shown: { wrong: true, right: false } });
    }
    if (prank.kind !== "names") return;
    const a = names.find((mark) => mark.code === prank.a), b = names.find((mark) => mark.code === prank.b);
    if (!a || !b) return;
    [a.at, b.at] = [{ wrong: b.at.right, right: a.at.right }, { wrong: a.at.right, right: b.at.right }];
    a.by = b.by = by;
  });

  // Capitals: a star and its name on the side the page asks for.
  const beside = (star: Point, side: Side, text: string): Point => {
    const reach = starRadius(font) + 2, half = textWidth(text, font) / 2 + 1;
    return side === "e" ? [star[0] + reach + half, star[1]] : side === "w" ? [star[0] - reach - half, star[1]] : [star[0], star[1] + (side === "n" ? -1 : 1) * (reach + font * 0.48)];
  };
  const seats = layer !== "capitals" ? [] : page.capitals.flatMap((code) => { const spot = capitals.get(code); return spot && landOf(code) ? [{ code, side: set.capitals[code], star: project(spot) }] : []; });
  const stars: CapitalMark[] = seats.map(({ code, side, star }) => {
    const text = capitalName(code, locale), { by, at, shown } = bent(code, star);
    return { code, by, shown, lines: same([text]), angle: same(0), star: at, at: { wrong: beside(at.wrong, side, text), right: beside(star, side, text) } };
  });
  pranks.forEach((prank, by) => {
    if (prank.kind !== "capital") return;
    const mark = stars.find((star) => star.code === (prank.how === "swapped" ? prank.a : prank.code));
    if (!mark) return;
    mark.by = by;
    if (prank.how === "swapped") {
      const other = stars.find((star) => star.code === prank.b), sideOf = (code: Code) => set.capitals[code];
      if (!other) return;
      other.by = by;
      const [here, there] = [mark.star.right, other.star.right];
      mark.star = { wrong: there, right: here }; other.star = { wrong: here, right: there };
      mark.at = { wrong: beside(there, sideOf(prank.b), mark.lines.right[0]), right: mark.at.right };
      other.at = { wrong: beside(here, sideOf(prank.a), other.lines.right[0]), right: other.at.right };
    } else {
      const city = prank.how === "city" ? CITIES[prank.city] : null, star = project(city ? city.at : prank.how === "strayed" ? prank.to : [0, 0]);
      const text = city ? city.name[locale] : mark.lines.right[0], side = prank.how === "city" ? set.cities[prank.city] : set.capitals[mark.code];
      mark.star = { wrong: star, right: mark.star.right };
      mark.lines = { wrong: [text], right: mark.lines.right };
      mark.at = { wrong: beside(star, side, text), right: mark.at.right };
    }
  });

  // Flags stand next to the name of their country.
  const flagHeight = Math.round(font * 1.06), flags: FlagMark[] = layer !== "flags" ? [] : page.flags.flatMap((code) => {
    const side = set.flags[code], place = places.get(code), country = getCountryByCca3(code);
    if (!place || !country) return [];
    const flag = country.cca2.toLowerCase(), width = Math.round(flagHeight * Math.min(1.9, (ratios as Record<string, number>)[flag] ?? 1.5) * 10) / 10;
    const [x0, y0, x1, y1] = textBox(printedName(code, locale), place, font), gap = 2.5;
    const at: Point = side === "n" ? [place[0], y0 - gap - flagHeight / 2] : side === "s" ? [place[0], y1 + gap + 1 + flagHeight / 2] : side === "w" ? [x0 - gap - width / 2, place[1]] : [x1 + gap + width / 2, place[1]];
    const name = names.find((mark) => mark.code === code && mark.by >= 0 && turns.has(code));
    const change = bent(code, at);
    // Beside a name that has moved, not where the land would have carried it.
    if (name) change.at = { wrong: [at[0] + name.at.wrong[0] - name.at.right[0], at[1] + name.at.wrong[1] - name.at.right[1]], right: at };
    return [{ code, flag, width, height: flagHeight, ...change }];
  });
  pranks.forEach((prank, by) => {
    if (prank.kind !== "flags") return;
    const a = flags.find((mark) => mark.code === prank.a), b = flags.find((mark) => mark.code === prank.b);
    if (!a || !b) return;
    [a.at, b.at] = [{ wrong: b.at.right, right: a.at.right }, { wrong: a.at.right, right: b.at.right }];
    a.by = b.by = by;
  });

  const islands: IslandMark[] = pranks.flatMap((prank, by) => {
    if (prank.kind !== "island") return [];
    const at = project(prank.at), ring = islandRing(ISLANDS[prank.id].shape, at, font), box = boxOf([ring]), name = islandName(prank.id, locale);
    return [{ id: prank.id, by, ring, at, name, nameAt: [at[0], box[3] + font * (0.62 + 0.51 * (name.length - 1))] as Point, shown: { wrong: true, right: false } }];
  });

  // Where land has been drawn into the sea there is no room for the name of the sea; that page goes without it.
  const adrift: Box[] = [
    ...actors.filter((actor) => actor.turn.wrong.e || actor.turn.wrong.f || actor.copy).map((actor) => boxOf([actor.land.main.map((point) => apply(actor.turn.wrong, point))])),
    ...names.filter((mark) => mark.by >= 0 && mark.shown.wrong && ["twin", "moved", "size"].includes(pranks[mark.by].kind)).map((mark) => textBox(mark.lines.wrong, mark.at.wrong, font)),
    ...islands.flatMap((mark) => [boxOf([mark.ring]), textBox(mark.name, mark.nameAt, font)]),
    ...flags.filter((mark) => mark.by >= 0 && ["twin", "moved", "size"].includes(pranks[mark.by].kind)).map((mark) => boxAt(mark.at.wrong, mark.width, mark.height)),
  ];
  const swapped = pranks.flatMap((prank) => (prank.kind === "seas" ? [prank.a, prank.b] : []));
  const seas: SeaMark[] = page.seas.map((id) => ({ id, by: -1, shown: same(true), lines: same(SEAS[id].print[locale].split("\n")), angle: same(0), at: same(project(set.seas[id])) }))
    .filter((mark) => swapped.includes(mark.id) || !adrift.some((box) => clash(grow(box, 2), textBox(mark.lines.right, mark.at.right, font))));
  pranks.forEach((prank, by) => {
    if (prank.kind !== "seas") return;
    const a = seas.find((mark) => mark.id === prank.a), b = seas.find((mark) => mark.id === prank.b);
    if (!a || !b) return;
    [a.at, b.at] = [{ wrong: b.at.right, right: a.at.right }, { wrong: a.at.right, right: b.at.right }];
    a.by = b.by = by;
  });

  // Equator, tropics and Arctic Circle with their names along them.
  const parallel = (lat: number): Ring => Array.from({ length: 81 }, (_, i) => project([page.centre[0] + (i - 40) * 1.75, lat]));
  const lines: LineMark[] = page.lines.map((id) => {
    const by = pranks.findIndex((prank) => prank.kind === "line" && (prank.id === id || (prank.how === "swapped" && prank.as === id))), prank = by < 0 ? null : pranks[by], lng = set.lines[id] ?? page.centre[0];
    const right = labelAlong(project, font, LINES[id].lat, lng), lat = prank?.kind === "line" && prank.how === "shifted" ? prank.lat : LINES[id].lat, wrong = labelAlong(project, font, lat, lng);
    const as = prank?.kind !== "line" || prank.how === "shifted" ? id : prank.id === id ? prank.as : prank.id;
    return { id, by, shown: same(true), lines: { wrong: [LINES[as].name[locale]], right: [LINES[id].name[locale]] }, at: { wrong: wrong.at, right: right.at }, angle: { wrong: wrong.angle, right: right.angle }, path: { wrong: parallel(lat), right: parallel(LINES[id].lat) } };
  });

  const turned = pranks.findIndex((prank) => prank.kind === "compass"), rose = turned < 0 ? null : pranks[turned], letters = COMPASS[locale];
  const how = rose?.kind === "compass" ? rose.how : null;
  const compass: CompassMark = {
    by: turned, shown: same(true), at: project(set.compass), radius: compassRadius(font),
    angle: { wrong: how === "down" ? 180 : how === "left" ? -90 : how === "right" ? 90 : 0, right: 0 },
    letters: { wrong: how === "eastwest" ? [letters[0], letters[3], letters[2], letters[1]] : letters, right: letters },
  };
  const headed = pranks.findIndex((prank) => prank.kind === "title"), heading = headed < 0 ? null : pranks[headed];
  const title: TitleMark = { by: headed, shown: same(true), text: { wrong: TITLES[heading?.kind === "title" ? heading.as : page.id].name[locale], right: TITLES[page.id].name[locale] } };

  return { ground, locale, font, pranks, actors, names, capitals: stars, flags, seas, lines, compass, title, islands };
}

/** What a value is while the pranks in `solved` have been put right. */
export const now = <T,>(value: Both<T>, by: number, solved: ReadonlySet<number>): T => (by < 0 || solved.has(by) ? value.right : value.wrong);

export const flagBox = (mark: FlagMark, at: Point): Box => boxAt(at, mark.width, mark.height);
export const compassBox = ({ at, radius }: CompassMark): Box => grow([at[0], at[1], at[0], at[1]], radius);

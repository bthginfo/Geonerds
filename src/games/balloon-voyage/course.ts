import type { Difficulty } from "@/lib/types";
import { getCountryByCca3 } from "@/data/countries";
import { createSeededRandom, seededShuffle } from "@/lib/random";
import { crest, groundAt, type Route, type RouteEntry, type RouteLeg, type RoutePlace } from "./route-data";

/** Size of the balloon in height units; positions name the bottom of its basket. */
export const BALLOON = { half: 6.2, tall: 17.5, centre: 8.75 } as const;
/** Highest position of the basket. */
export const CEILING = 99 - BALLOON.tall;

export interface Ring { code: string; y: number }
export interface Gate {
  index: number; t: number; from: string; to: string;
  rings: Ring[];
  /** Index of the ring of the country that comes next. */
  right: number;
  r: number;
  sign: "both" | "name" | "flag";
}
/** rx in seconds, ry in height units. */
export interface Cloud { t: number; y: number; rx: number; ry: number; phase: number }
/** Thunder clouds drift up and down a little. */
export const cloudY = (cloud: Pick<Cloud, "y" | "phase">, clock: number) => cloud.y + Math.sin(clock * 1.1 + cloud.phase * 6.3) * 1.2;
export interface Star { t: number; y: number }
export interface Card { t: number; y: number; place: RoutePlace }
export interface Course {
  route: Route; difficulty: Difficulty;
  gates: Gate[]; clouds: Cloud[]; stars: Star[]; cards: Card[];
  /** Part of the route that is flown; the whole one except when practising mistakes. */
  begin: number; end: number;
  /** A line through the landscape that misses everything; the scenery is arranged around it. */
  flow: (t: number) => number;
}

/** Clear air around a border, in seconds: nothing may hide or block the rings. */
export const CLEAR = { before: 3, after: 1.3 } as const;
export const STARS_PER_LEG = 7;

const chance = (random: () => number, from: number, to: number) => from + (to - from) * random();
const pick = <T,>(random: () => number, list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** Wrong answers for a border: far away on easy, next door on medium, the closest look-alikes on hard. */
export function decoysFor(leg: RouteLeg, before: string | undefined, difficulty: Difficulty, count: number, random: () => number): string[] {
  const near = (leg.d ?? []).filter(([code]) => code !== before && getCountryByCca3(code));
  let pool: string[];
  if (difficulty === "easy") {
    const far = near.filter(([code, km, turn]) => km >= 90 && km < 3200 && Math.abs(turn) >= 45 && (getCountryByCca3(code)?.difficulty ?? 9) <= 2);
    pool = (far.length ? far : near).slice(0, 4).map(([code]) => code);
  } else pool = near.slice(0, difficulty === "medium" ? 5 : 4).map(([code]) => code);
  const out: string[] = [];
  while (out.length < count && pool.length) { const code = pick(random, pool); out.push(code); pool = pool.filter((other) => other !== code); }
  return out;
}

/** Lowest height at a border that still lets a balloon come down from the mountain before it and up over the one behind. */
function reach(route: Route, t: number) {
  let floor = 0;
  for (let s = 0.1; s <= 2; s += 0.1) floor = Math.max(floor, groundAt(route, t - s) + 2 - 12 * Math.max(0, s - 0.35), groundAt(route, t + s) + 2 - 14 * Math.max(0, s - 0.35));
  return floor;
}

/** Heights of the rings between the ground and the top of the picture. */
function placeRings(floor: number, count: number, random: () => number): { r: number; ys: number[] } | null {
  const top = 98.6, bottom = floor + 1.8;
  for (const r of count === 3 ? [10, 9.4] : [11, 10.4, 9.8, 9.2]) {
    const gap = 1.8, need = count * 2 * r + (count - 1) * gap, spare = top - bottom - need;
    if (spare < 0) continue;
    // The spare height is dealt out at random, so the rings never stand in the same places.
    const cuts = Array.from({ length: count + 1 }, () => 0.25 + random()), sum = cuts.reduce((a, b) => a + b, 0);
    let y = bottom;
    return { r, ys: Array.from({ length: count }, (_, i) => { y += (cuts[i] / sum) * spare * 0.96 + (i ? gap : 0); const centre = y + r; y += 2 * r; return centre; }) };
  }
  return null;
}

function noise(random: () => number) {
  const values = Array.from({ length: 160 }, random);
  return (x: number) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f), a = values[((i % 160) + 160) % 160], b = values[(((i + 1) % 160) + 160) % 160]; return a + (b - a) * s; };
}

const CLOUDS: Record<Difficulty, readonly number[]> = { easy: [0, 1, 1], medium: [1, 1, 2], hard: [2, 2, 3] };

export function buildCourse(route: Route, seed: string, difficulty: Difficulty, only?: ReadonlySet<string>): Course {
  const random = createSeededRandom(`${seed}:${route.id}:${difficulty}`);
  const gates: Gate[] = [];
  // Two bags of places for the right ring, so that no height is worth guessing.
  const bags: Record<number, number[]> = { 2: [], 3: [] };
  route.legs.slice(1).forEach((leg, index) => {
    const from = route.legs[index].c, floor = Math.max(crest(route, leg.t - 0.75, leg.t + 0.5), reach(route, leg.t));
    let placed = difficulty === "hard" ? placeRings(floor, 3, random) : null;
    placed ??= placeRings(floor, 2, random) ?? { r: 9, ys: [floor + 10.5, 89] };
    const count = placed.ys.length;
    const decoys = decoysFor(leg, index > 0 ? route.legs[index - 1].c : undefined, difficulty, count - 1, random);
    if (!bags[count].length) bags[count] = seededShuffle(count === 2 ? [0, 1, 0, 1] : [0, 1, 2, 0, 1, 2], `${seed}:${route.id}:${index}`);
    const right = bags[count].pop()!;
    const order = [...decoys];
    order.splice(right, 0, leg.c);
    gates.push({
      index, t: leg.t, from, to: leg.c, right, r: placed.r,
      rings: order.map((code, i) => ({ code, y: placed.ys[i] })),
      sign: difficulty === "hard" ? (index % 2 ? "flag" : "name") : "both",
    });
  });

  // A pleasant line to fly: over every summit, up and down in between, and to the middle of the
  // rings before each border, so that all of them are within reach and none is given away.
  const wander = noise(random), STEP = 0.1, line = new Float32Array(Math.ceil(route.total / STEP) + 2);
  let y = groundAt(route, 0), next = 0;
  for (let i = 0; i < line.length; i++) {
    const t = i * STEP, floor = Math.min(CEILING - 2, crest(route, t - 0.35, t + 0.6) + 5.5);
    while (next < gates.length && gates[next].t <= t) next++;
    const goal = floor + (CEILING - 3 - floor) * (0.08 + 0.78 * wander(t / 1.9)), gate = gates[next], passed = gates[next - 1];
    let wish = goal;
    if (passed && t - passed.t < 0.5) wish = passed.rings[passed.right].y - BALLOON.centre;
    if (gate && gate.t - t < 4.4) wish = (gate.rings[0].y + gate.rings[gate.rings.length - 1].y) / 2 - BALLOON.centre;
    if (gate && gate.t - t < CLEAR.before) wish = gate.rings[gate.right].y - BALLOON.centre;
    const near = gate && gate.t - t < 0.8 ? 0 : floor;
    y = Math.max(near, y + Math.max(-15 * STEP, Math.min(19 * STEP, (wish - y) * 0.16)));
    line[i] = Math.min(CEILING, y);
  }
  const flow = (t: number) => { const x = Math.max(0, Math.min(line.length - 1.001, t / STEP)), i = Math.floor(x); return line[i] + (line[i + 1] - line[i]) * (x - i); };

  const clouds: Cloud[] = [], stars: Star[] = [], cards: Card[] = [];
  route.legs.forEach((leg, index) => {
    const last = index === route.legs.length - 1, from = leg.t + (index ? CLEAR.after : 2.4), to = last ? route.total - 3.6 : route.legs[index + 1].t - CLEAR.before;
    if (to - from < 1) return;
    const taken: [number, number][] = [], free = (t: number, half: number) => taken.every(([at, width]) => Math.abs(at - t) >= half + width);

    const here = route.places.filter((place) => place.t >= leg.t && place.t < (route.legs[index + 1]?.t ?? route.total + 1)).flatMap((place) => {
      const t = Math.max(from + 0.2, Math.min(to, place.t));
      return Math.abs(t - place.t) <= 1.5 ? Array.from({ length: place.kind === "c" ? 2 : 4 }, () => ({ place, t })) : [];
    });
    if (here.length) { const { place, t } = pick(random, here); cards.push({ t, y: flow(t) + BALLOON.centre, place }); taken.push([t, 0.5]); }

    for (let n = pick(random, CLOUDS[difficulty]) - (index === 0 ? 1 : 0); n > 0; n--) for (let tries = 0; tries < 8; tries++) {
      const t = chance(random, from + 0.5, to), ry = chance(random, 4.8, 6), rx = chance(random, 0.32, 0.42);
      if (!free(t, 0.95)) continue;
      const low = Math.min(flow(t - 0.45), flow(t), flow(t + 0.45)), high = Math.max(flow(t - 0.45), flow(t), flow(t + 0.45)), ground = crest(route, t - rx, t + rx);
      const above = high + BALLOON.tall + 4 + ry + random() * 5, below = low - 4 - ry - random() * 5, up = above < 97 - ry * 0.4, down = below > ground + ry + 1.5;
      if (!up && !down) continue;
      clouds.push({ t, y: up && (!down || random() < 0.5) ? above : below, rx, ry, phase: random() });
      taken.push([t, 0.45]);
      break;
    }

    let left = STARS_PER_LEG;
    for (const size of [4, 3]) for (let tries = 0; tries < 8; tries++) {
      const gap = 0.19, half = ((size - 1) * gap) / 2, t = chance(random, from + half, to - half);
      if (size > left || to - from < 2 * half || !free(t, half + 0.12)) continue;
      const bend = chance(random, -4, 4), centre = BALLOON.centre + 2;
      for (let k = 0; k < size; k++) { const at = t - half + k * gap; stars.push({ t: at, y: Math.max(groundAt(route, at) + 4, flow(at) + centre + bend * Math.sin((Math.PI * k) / (size - 1))) }); }
      taken.push([t, half + 0.1]); left -= size;
      break;
    }
  });
  const byTime = (a: { t: number }, b: { t: number }) => a.t - b.t;

  let begin = 0, end = route.total;
  const missed = only ? gates.filter((gate) => only.has(gateKey(gate))) : [];
  if (missed.length) {
    begin = Math.max(0, missed[0].t - 5.2);
    if (begin < 4) begin = 0;
    const stop = missed[missed.length - 1];
    if (stop.index < gates.length - 1) end = stop.t + 2.6;
  }
  return { route, difficulty, gates, clouds: clouds.sort(byTime), stars: stars.sort(byTime), cards: cards.sort(byTime), begin, end, flow };
}

export const gateKey = (gate: { from: string; to: string }) => `${gate.from}-${gate.to}`;

// ---------- which route

const DAY = 86_400_000;
/** Everybody flies the same route on the same day; none comes back before all others had their turn. */
export function dailyRoute(routes: readonly RouteEntry[], seed: string): RouteEntry {
  const pool = routes.filter((route) => !route.tour), date = /(\d{4})-(\d{2})-(\d{2})/.exec(seed), level = seed.slice(seed.lastIndexOf(":") + 1);
  if (!date) return pool[Math.floor(createSeededRandom(seed)() * pool.length)];
  return seededShuffle(pool, `balloon-days:${level}`)[Math.floor(Date.UTC(+date[1], +date[2] - 1, +date[3]) / DAY) % pool.length];
}

const bordersOf = (route: RouteEntry) => route.legs.slice(1).map((code, i) => `${route.legs[i]}-${code}`);

/** Routes whose borders the player has not crossed lately. */
function freshest(pool: RouteEntry[], seen?: ReadonlySet<string>) {
  if (!seen?.size || pool.length < 2) return pool;
  const share = (route: RouteEntry) => { const keys = bordersOf(route); return keys.filter((key) => seen.has(key)).length / keys.length; };
  const least = Math.min(...pool.map(share));
  return pool.filter((route) => share(route) <= least + 0.12);
}

/** The next flight of an endless voyage: from the city just reached if there is one, never straight back. */
export function nextRoute(routes: readonly RouteEntry[], flown: readonly string[], random: () => number, seen?: ReadonlySet<string>): RouteEntry {
  const last = routes.find((route) => route.id === flown[flown.length - 1]);
  if (!last) return pick(random, freshest(routes.filter((route) => !route.tour), seen));
  const fresh = routes.filter((route) => !flown.includes(route.id) && !(route.from.en === last.to.en && route.to.en === last.from.en));
  const here = fresh.filter((route) => route.from.en === last.to.en && !route.tour);
  // The way round the world is the reward for the third arrival.
  const tour = flown.length >= 3 ? fresh.filter((route) => route.tour) : [];
  const pool = tour.length && !flown.some((id) => id.startsWith("around")) ? tour : here.length ? here : fresh.filter((route) => !route.tour);
  return pick(random, pool.length ? freshest(pool, seen) : routes.filter((route) => route.id !== last.id));
}

/** The route that holds most of the borders a player wants to practise again. */
export function practiceRoute(routes: readonly RouteEntry[], only: ReadonlySet<string>): RouteEntry | undefined {
  let best: RouteEntry | undefined, most = 0;
  for (const route of routes) { const hits = bordersOf(route).filter((key) => only.has(key)).length; if (hits > most || (hits === most && best && hits > 0 && route.seconds < best.seconds)) { most = hits; best = route; } }
  return best;
}

import { getCountryByCca3 } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { smooth, snowLine } from "./light";
import { POST, PRE, RATE, groundAt, legAt, lift, pointAt, type Route } from "./route-data";
import { LANDMARKS } from "./sprites";

/** Everything that stands in the landscape, worked out once per route. */
export interface Thing { t: number; name: string; size: number; flip: boolean; sink: number }
export interface Run { from: number; to: number; kind: string }
/** A summit with its shaded side: times and heights of the crease and of the slope behind it. */
export interface Peak { t: number; y: number; end: number; crease: [number, number][] }
export interface Scenery {
  /** Samples per second of the profiles below. */
  rate: number;
  /** Ground line, on water the sea bed; then three paper sheets in front of it that end at every coast. */
  sheets: [Float32Array, Float32Array, Float32Array, Float32Array];
  /** Lower edge of the water: the shore, and further out everything down to the end of the picture. */
  bowl: Float32Array;
  runs: Run[];
  /** Kinds of land that are wide enough to show, with the sea bed and without. */
  zones: [Run[], Run[]];
  water: Run[];
  /** What stands on each sheet. */
  things: [Thing[], Thing[], Thing[], Thing[]];
  boats: Thing[];
  peaks: Peak[];
  /** Height of the snow line, two per second. */
  snow: Float32Array;
  /** Zigzag for the lower edge of the snow, per sample. */
  jag: Float32Array;
}

export const FINE = 3;

const at = (values: Float32Array, rate: number, t: number) => { const x = Math.max(0, Math.min(values.length - 1.001, (t + PRE) * rate)), i = Math.floor(x); return values[i] + (values[i + 1] - values[i]) * (x - i); };
export const sample = at;

function blur(values: Float32Array, radius: number) {
  const out = new Float32Array(values.length);
  let sum = 0, count = 0;
  for (let i = -radius; i < values.length; i++) {
    if (i + radius < values.length) { sum += values[i + radius]; count++; }
    if (i - radius - 1 >= 0) { sum -= values[i - radius - 1]; count--; }
    if (i >= 0) out[i] = sum / count;
  }
  return out;
}

type Style = "europe" | "north" | "arab" | "africa" | "steppe" | "east" | "southeast" | "south" | "latin" | "america" | "oceania";
function styleOf(code: string): Style {
  const c = getCountryByCca3(code), sub = c?.subregion ?? "";
  if (code === "MNG" || code === "KGZ" || code === "KAZ") return "steppe";
  if (/Northern Africa|Western Asia|Central Asia/.test(sub) || ["IRN", "AFG", "PAK", "NER", "MLI", "TCD", "MRT", "TUR"].includes(code)) return ["GEO", "ARM", "CYP"].includes(code) ? "europe" : "arab";
  if (/Northern Europe|Nordic/.test(sub) || ["ISL", "NOR", "SWE", "FIN", "EST"].includes(code)) return "north";
  if (c?.region === "Europe") return "europe";
  if (c?.region === "Africa") return "africa";
  if (/South-?[Ee]ast/.test(sub)) return "southeast";
  if (/Southern Asia/.test(sub)) return "south";
  if (c?.region === "Asia") return "east";
  if (c?.region === "Oceania") return "oceania";
  if (["USA", "CAN"].includes(code)) return "america";
  return "latin";
}
const HOUSES: Record<Style, readonly string[]> = {
  europe: ["gable", "gable", "barn", "church", "gable"], north: ["cabin", "cabin", "gable", "church"], arab: ["adobe", "adobe", "dome", "minaret", "adobe"], africa: ["hut", "hut", "adobe", "hut"],
  steppe: ["yurt", "yurt", "yurt", "dome"], east: ["shrine", "gable", "stilt", "barn"], southeast: ["stilt", "stilt", "shrine", "stilt"], south: ["dome", "adobe", "shrine", "adobe", "minaret"],
  latin: ["barn", "gable", "church", "barn"], america: ["cabin", "gable", "barn", "church"], oceania: ["stilt", "cabin", "stilt"],
};
const PLANTS: Record<string, readonly [density: number, names: readonly string[]]> = {
  f: [0.85, ["oak", "lime", "oak", "poplar", "bush", "fir", "lime"]], t: [1.25, ["jungle", "jungle", "palm", "jungle", "bush"]], b: [1.2, ["spruce", "fir", "spruce", "spruce", "fir", "bush"]],
  m: [0.6, ["cypress", "pine", "olive", "olive", "cypress", "bush"]], a: [0.42, ["acacia", "tuft", "acacia", "tuft", "bush", "baobab"]], p: [0.3, ["tuft", "bush", "tuft", "shrub", "oak"]],
  d: [0.16, ["dune", "dune", "rock", "tuft"]], r: [0.22, ["rock", "boulder", "tuft", "rock"]], u: [0.4, ["shrub", "tuft", "boulder", "shrub"]], i: [0.18, ["ice"]], l: [0, []], s: [0, []],
};

function animal(kind: string, style: Style, code: string, metres: number, roll: number): string | null {
  if (code === "AUS") return kind === "l" || kind === "s" ? null : "kangaroo";
  if (style === "latin" && metres > 2300) return "llama";
  if (metres > 2600 && ["south", "steppe", "east", "arab"].includes(style)) return "yak";
  if (style === "africa" && (kind === "a" || kind === "p")) return roll < 0.5 ? "elephant" : "giraffe";
  if (kind === "d" || (kind === "r" && style === "arab")) return code === "USA" || style === "latin" ? null : "camel";
  if (kind === "u" || (kind === "b" && style === "north")) return "deer";
  if (["f", "p", "m"].includes(kind) && ["europe", "north", "latin", "steppe"].includes(style)) return "sheep";
  return null;
}

export function buildScenery(route: Route): Scenery {
  const random = createSeededRandom(`scenery:${route.id}`), rate = RATE * FINE, count = (route.ground.length - 1) * FINE + 1;
  const base = new Float32Array(count), jag = new Float32Array(count), kindAt = (t: number) => route.biomes[Math.max(0, Math.min(route.biomes.length - 1, Math.round((t + PRE) * RATE)))];
  for (let i = 0; i < count; i++) {
    const k = Math.min(route.ground.length - 2, Math.floor(i / FINE)), f = i / FINE - k, a = route.ground[k], b = route.ground[k + 1], wet = route.biomes[k] === "s" && a === 0, wetNext = route.biomes[k + 1] === "s" && b === 0;
    // The sea bed drops away from the shore; its real depth shows as a silhouette under the water.
    const deepA = wet ? -(5 + route.bed[k] * 8.5) : a, deepB = wetNext ? -(5 + route.bed[k + 1] * 8.5) : b;
    const slope = Math.abs(b - a), rough = i % FINE && !wet && route.biomes[k] !== "d" ? Math.min(0.5, slope * 0.3) : 0;
    base[i] = deepA + (deepB - deepA) * f + (random() - 0.5) * rough;
    jag[i] = random();
  }
  // Seconds to the next coast, negative at sea.
  const coast = new Float32Array(count).fill(9), wet = Array.from(base, (y) => y < 0);
  for (let i = 1; i < count; i++) coast[i] = wet[i] !== wet[i - 1] ? 0 : coast[i - 1] + 1 / rate;
  for (let i = count - 2; i >= 0; i--) coast[i] = Math.min(coast[i], wet[i] !== wet[i + 1] ? 0 : coast[i + 1] + 1 / rate);
  const bowl = new Float32Array(count);
  for (let i = 0; i < count; i++) if (wet[i]) { base[i] = Math.max(base[i], -1 - coast[i] * 26); bowl[i] = base[i] - Math.max(0, coast[i] - 0.1) * 170; }
  const land = base.map((y) => Math.max(0, y)), shift = (values: Float32Array, by: number) => values.map((_, i) => values[Math.max(0, Math.min(count - 1, i + by))]);
  const first = blur(land, 5), second = shift(blur(blur(land, 13), 9), 8), third = shift(blur(blur(land, 34), 26), -14), sheets: Scenery["sheets"] = [base, new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  const wave = (i: number, length: number, phase: number) => Math.sin((i / rate) * length + phase) * 0.6 + Math.sin((i / rate) * length * 2.3 + phase * 3) * 0.4;
  // Every sheet runs out into the water as a headland of its own.
  const ends = (i: number, y: number, from: number, long: number) => { const f = wet[i] ? smooth((coast[i] - from) / long) : 0; return y + (-34 - y) * f; };
  for (let i = 0; i < count; i++) {
    sheets[1][i] = ends(i, Math.min(land[i] - 1.3, first[i] * 0.86 - 2.1 + wave(i, 3.1, 1) * 0.5), 0.05, 0.62);
    sheets[2][i] = ends(i, Math.min(land[i] - 2.6, second[i] * 0.6 - 5 + wave(i, 2.1, 4) * 0.8), 0.18, 0.8);
    sheets[3][i] = ends(i, Math.min(land[i] - 6, third[i] * 0.28 - 9.4 + wave(i, 1.4, 2)), 0, 0.9);
  }

  const runs: Run[] = [];
  for (let i = 0; i < route.biomes.length; i++) { const kind = route.biomes[i], last = runs[runs.length - 1], t = i / RATE - PRE; if (last && last.kind === kind) last.to = t; else { if (last) last.to = t; runs.push({ from: t, to: t, kind }); } }
  const zoned = (all: Run[]) => { const out: Run[] = []; for (const run of all) { const last = out[out.length - 1]; if (last && (last.kind === run.kind || run.to - run.from < 0.2)) last.to = run.to; else out.push({ ...run }); } return out; };
  // The sheets in front reach out into the water; each coast has its own colour from the middle of the sea on.
  const dry = runs.filter((run) => run.kind !== "s"), zones: Scenery["zones"] = [zoned(runs), zoned(dry.map((run, i) => ({ ...run, from: i ? (dry[i - 1].to + run.from) / 2 : run.from })))];
  const water = runs.filter((run) => run.kind === "s" && groundAt(route, (run.from + run.to) / 2) < 0.5);

  const snow = new Float32Array(route.path.length);
  for (let i = 0; i < snow.length; i++) snow[i] = lift(snowLine(route.path[i][1]));

  // ---- summits and their shaded sides
  const peaks: Peak[] = [], reach = Math.round(rate * 0.16);
  for (let i = reach; i < count - reach; i++) {
    const y = base[i];
    if (y < 5) continue;
    let top = true;
    for (let k = 1; k <= reach && top; k++) top = base[i - k] <= y && base[i + k] < y;
    if (!top) continue;
    let end = i, low = y;
    while (end < count - 1 && end - i < rate * 1.4 && base[end + 1] < low + 0.5) { end++; low = Math.min(low, base[end]); }
    const drop = y - base[end];
    if (drop < 1.8) continue;
    const width = end - i, depth = Math.min(y - 1, drop * 1.05 + 1.5), steps = Math.max(3, Math.min(6, Math.round(depth / 3.2))), crease: [number, number][] = [];
    for (let k = 1; k <= steps; k++) { const f = k / steps, side = k % 2 ? 0.17 : -0.05; crease.push([(i + width * f * (0.16 + side * (1 - f * 0.4))) / rate - PRE, y - depth * f]); }
    peaks.push({ t: i / rate - PRE, y, end: end / rate - PRE, crease });
    i = Math.max(i, end - reach);
  }

  // ---- plants, villages, animals
  const things: Scenery["things"] = [[], [], [], []], total = route.total, slopeAt = (t: number) => (groundAt(route, t + 0.12) - groundAt(route, t - 0.12)) / 0.24;
  /** The steeper of the two sides: high on a summit too, where the slope through the point is level. */
  const steepAt = (t: number) => { const y = groundAt(route, t); return Math.max(Math.abs(groundAt(route, t + 0.12) - y), Math.abs(y - groundAt(route, t - 0.12))) / 0.12; };
  const styles = route.legs.map((leg) => styleOf(leg.c));
  // Room for the basket where the journey begins and ends.
  const taken: [number, number][] = [[0, 0.1], [total, 0.1]];
  const free = (t: number, half: number) => taken.every(([c, w]) => Math.abs(c - t) > half + w);
  for (const place of route.places) if (place.art && LANDMARKS[place.art]) {
    // On firm ground, and as level as the neighbourhood allows; the foot stands on the lowest point below it.
    const half = Math.min(0.5, LANDMARKS[place.art][0] / 52);
    let best = place.t, least = Infinity, foot = 0;
    for (let d = -0.9; d <= 0.9; d += 0.1) {
      const t = place.t + d;
      if (Math.abs(t) < half + 0.12 || Math.abs(t - total) < half + 0.12) continue;
      let low = Infinity, high = -Infinity, wetter = 0;
      for (let k = -1; k <= 1; k += 0.25) { const y = groundAt(route, t + k * half); low = Math.min(low, y); high = Math.max(high, y); if ("sl".includes(kindAt(t + k * half * 0.8))) wetter++; }
      const cost = high - low + Math.abs(d) * 4 + wetter * 30;
      if (cost < least) { least = cost; best = t; foot = groundAt(route, t) - low; }
    }
    if (least < 60 && free(best, half)) { things[0].push({ t: best, name: place.art, size: 1, flip: false, sink: 0.35 + foot }); taken.push([best, half + 0.06]); }
  }
  const towns = [...route.towns];
  for (const t of [0, total]) if (!towns.some(([c]) => Math.abs(c - t) < 0.5)) towns.push([t, 2]);
  for (const [t, size] of towns) {
    const span = size === 3 ? 0.62 : size === 2 ? 0.42 : size === 1 ? 0.28 : 0.17, style = styles[legAt(route, Math.max(0, Math.min(total, t)))], homes = HOUSES[style], n = [3, 5, 9, 14][size];
    if (kindAt(t) === "s" && kindAt(t + 0.3) === "s" && kindAt(t - 0.3) === "s") continue;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.2 + random() * 0.6) / n, at = t - span + 2 * span * u, centre = 1 - Math.abs(u - 0.5) * 2;
      if (["s", "l"].includes(kindAt(at)) || steepAt(at) > 15 || !free(at, 0.05)) continue;
      const tower = size >= 2 && random() < (size === 3 ? 0.78 : 0.5) * (0.35 + centre);
      const name = tower ? `block${1 + Math.floor(random() * 4)}` : homes[Math.floor(random() * homes.length)];
      things[0].push({ t: at, name, size: tower ? 0.55 + centre * 0.5 + random() * 0.15 : 0.72 + random() * 0.2, flip: random() < 0.5, sink: 0.2 + Math.abs(slopeAt(at)) * 0.05 });
    }
    taken.push([t, span + 0.06]);
  }
  // Nothing grows in front of the places where the journey begins and ends, and little in front of a big city.
  const views: [number, number, number][] = [[0, 0.8, 1], [total, 0.95, 1], ...towns.filter(([, size]) => size >= 2).map(([t]): [number, number, number] => [t, 0.5, 0.65])];
  for (const sheet of [0, 1, 2, 3] as const) {
    const step = [0.085, 0.12, 0.2, 0.42][sheet], size = [0.56, 0.8, 1.2, 1.9][sheet];
    for (let t = -PRE; t < total + POST; t += step * (0.55 + random() * 0.9)) {
      const kind = kindAt(t), [density, names] = PLANTS[kind] ?? [0, []], y = groundAt(route, t), line = at(snow, 2, t), slope = Math.abs(slopeAt(t));
      // Woods come in patches.
      const patch = 0.55 + 0.75 * Math.sin(t * 1.7 + Math.sin(t * 0.61) * 2.2);
      if (!names.length || random() > density * patch || (sheet < 2 && slope > 17) || (sheet < 2 && y > line * 0.74) || (sheet === 0 && !free(t, 0.03))) continue;
      if (sheet && views.some(([c, half, share]) => Math.abs(t - c) < half * (0.8 + sheet * 0.2) && (share === 1 || random() < share))) continue;
      const code = route.legs[legAt(route, t)].c, choice = names[Math.floor(random() * names.length)], name = choice === "rock" && ["USA", "MEX"].includes(code) ? "cactus" : choice === "baobab" && (styles[legAt(route, t)] !== "africa" || random() < 0.6) ? "acacia" : choice;
      things[sheet].push({ t, name, size: size * (0.75 + random() * 0.5) * (name === "dune" ? 1.5 : 1), flip: random() < 0.5, sink: sheet < 2 ? 0.15 + slope * 0.045 : 0.6 });
    }
  }
  for (let t = 0.8; t < total; t += 1.4 + random() * 2.2) {
    const metres = route.metres[Math.round((t + PRE) * RATE)], leg = legAt(route, t), name = animal(kindAt(t), styles[leg], route.legs[leg].c, metres, random());
    if (!name || Math.abs(slopeAt(t)) > 9 || !free(t, 0.12) || groundAt(route, t) > at(snow, 2, t) * 0.95) continue;
    const herd = name === "sheep" || name === "camel" ? 3 : name === "elephant" || name === "deer" || name === "llama" || name === "yak" ? 2 : 1;
    for (let i = 0; i < herd; i++) things[0].push({ t: t + i * (0.13 + random() * 0.05), name, size: (name === "giraffe" ? 0.92 : 0.8) * (i ? 0.72 + random() * 0.2 : 1), flip: random() < 0.25, sink: 0.12 });
  }
  const boats: Thing[] = [];
  for (const run of water) for (let t = run.from + 0.5 + random() * 0.5; t < run.to - 0.45; t += 1 + random() * 1.5) {
    const [lng, lat] = pointAt(route, t), long = run.to - run.from > 2.4, east = lng > 38 && lng < 82 && lat < 28, roll = random();
    const name = long && roll < 0.2 ? "whale" : long && roll < 0.32 ? "fluke" : roll < 0.45 ? "dolphin" : east && roll < 0.8 ? "dhow" : roll < 0.72 ? "sail" : long && roll < 0.9 ? "cargo" : "ferry";
    boats.push({ t, name, size: name === "cargo" ? 1.15 : 0.95, flip: random() < 0.35, sink: name === "whale" || name === "fluke" || name === "dolphin" ? 0.7 : 0.55 });
  }
  for (const list of things) list.sort((a, b) => a.t - b.t);
  boats.sort((a, b) => a.t - b.t);
  return { rate, sheets, bowl, runs, zones, water, things, boats, peaks, snow, jag };
}

/** Names of all cut-outs a route needs. */
export const spritesOf = (scenery: Scenery) => [...new Set([...scenery.things.flat(), ...scenery.boats].map((thing) => thing.name))];

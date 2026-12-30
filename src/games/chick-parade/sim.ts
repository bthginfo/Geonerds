import { angleBetween, clamp, cross, damp, dot, normalize, rotateAround, slerp, toLatLng, toVec3, type LatLng, type Vec3 } from "@/components/globe/math";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { pickFresh, type Recent } from "@/games/recent";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { shuffle } from "@/lib/utils";
import { EASTER, EASTER_ISLAND, isLand, roomySpots, scaleAt, type Spot, type World } from "./world";

/**
 * Lengths are counted in steps: one step is a degree where the world is drawn
 * at full size and less where countries are small (see scaleAt). Everything
 * therefore looks and feels the same everywhere on the planet.
 */
const DEG = Math.PI / 180;
/** Eggs of a full run; the last one is golden and lies on Easter Island. */
export const EGGS = 12;
/** Steps the bunny hops per second. */
export const SPEED = 27;
const BOOST = 1.6, BOOST_SECONDS = 2.6;
/** The bunny opens an egg when it comes this close. */
export const TOUCH = 2.7;
/** Seconds at the start of a question in which other eggs do not count. */
const START = 0.6;
/** Steps between two chicks. */
export const GAP = 4.3;
export const MIN_LAT = -57, MAX_LAT = 76;
export const FINALE_SECONDS = 6;

export interface Rules {
  /** Hardest countries asked for, and how much room they must have for an egg. */
  tier: number; room: number;
  /** Seconds to think, plus the pure travel time times slack. */
  think: number; slack: number;
  decoys: number; eggs: number;
  /** Share of the time after which an arrow shows the way; 1 for never. */
  arrow: number;
  /** Seconds until the fox comes for the first time and again; 0 for never. */
  fox: [number, number]; foxSpeed: number;
  /** Clues besides the name. */
  riddles: boolean;
}
export const RULES: Record<Difficulty, Rules> = {
  easy: { tier: 1, room: 2.5, think: 15, slack: 2.4, decoys: 2, eggs: 26, arrow: 0.12, fox: [0, 0], foxSpeed: 0, riddles: false },
  medium: { tier: 2, room: 1.5, think: 11, slack: 1.9, decoys: 3, eggs: 36, arrow: 0.55, fox: [20, 24], foxSpeed: 1.1, riddles: false },
  hard: { tier: 4, room: 1.05, think: 8, slack: 1.6, decoys: 4, eggs: 44, arrow: 1, fox: [13, 16], foxSpeed: 1.22, riddles: true },
};

export type Clue = "name" | "capital" | "flag" | "golden";
export interface Quest {
  code: string;
  clue: Clue;
  /** Seconds until the chick hatches on its own; Infinity in practice. */
  time: number;
  left: number;
  /** Wrong eggs touched so far. */
  wrong: string[];
  late: boolean;
  /** Set once the egg is open. */
  done?: { good: boolean; points: number };
}
export interface Egg { code: string; at: Vec3; style: number; /** Its country is known because the bunny touched it during this question. */ named: boolean; /** The bunny still stands on it. */ under: boolean; golden: boolean; open: boolean }
export interface Chick {
  id: number; code: string; style: number;
  /** Place on the path where it hatched; it waits there until its turn in the line comes. */
  from: number;
  at: Vec3; toward: Vec3; afloat: boolean; waiting: boolean;
}
export interface Fox { at: Vec3; toward: Vec3; state: "stalk" | "wait" | "carry" | "flee"; clock: number; loot: Chick | null }
export interface Carrot { id: number; at: Vec3; back: number }

export type SimEvent =
  | { type: "quest"; quest: Quest }
  | { type: "hatch"; quest: Quest; chick: Chick; at: Vec3 }
  | { type: "wrong"; quest: Quest; egg: Egg }
  | { type: "late"; quest: Quest }
  | { type: "carrot"; at: Vec3 }
  | { type: "splash" | "land"; at: Vec3 }
  | { type: "fox"; at: Vec3 }
  | { type: "snatched" | "rescued" | "lost"; code: string; at: Vec3 }
  | { type: "scared"; at: Vec3 }
  | { type: "arrived" }
  | { type: "finale" }
  | { type: "over" };

export interface Input {
  /** Where to go, as east and north; any length above zero counts. */
  way: [number, number] | null;
  /** A place to hop to. The bunny stops there. */
  goal: Vec3 | null;
}

const at = (p: LatLng): Vec3 => toVec3(p.lat, p.lng);
export const eastOf = (p: Vec3): Vec3 => normalize([p[2], 0, -p[0]]);
export const northOf = (p: Vec3): Vec3 => normalize(cross(p, eastOf(p)));
/** Unit direction from a to b along the ground. */
export const wayTo = (a: Vec3, b: Vec3): Vec3 => { const d = dot(a, b); return normalize([b[0] - a[0] * d, b[1] - a[1] * d, b[2] - a[2] * d]); };
const scaleHere = (p: Vec3) => { const { lat, lng } = toLatLng(p); return scaleAt(lat, lng); };
/** Steps between two close places. */
export const stepsApart = (a: Vec3, b: Vec3) => angleBetween(a, b) / DEG / scaleHere(a);

/** Steps along the straight way. */
export function travel(a: Vec3, b: Vec3): number {
  const angle = angleBetween(a, b) / DEG, parts = Math.max(1, Math.ceil(angle / 3));
  let sum = 0;
  for (let i = 0; i < parts; i++) sum += angle / parts / scaleHere(slerp(a, b, (i + 0.5) / parts));
  return sum;
}

const spotsOf = new WeakMap<World, Map<string, Spot[]>>();
const spotsFor = (world: World) => { let spots = spotsOf.get(world); if (!spots) { spots = roomySpots(world); spotsOf.set(world, spots); } return spots; };

/** Countries the level can ask for: known well enough and roomy enough for an egg. */
export function poolFor(world: World, difficulty: Difficulty): string[] {
  const rule = RULES[difficulty], spots = spotsFor(world);
  return COUNTRIES.filter((c) => {
    const spot = spots.get(c.cca3)?.[0];
    return c.independent && c.difficulty <= rule.tier && spot && spot.lat > MIN_LAT && spot.lat < MAX_LAT - 2 && spot.room / scaleAt(spot.lat, spot.lng) >= rule.room;
  }).map((c) => c.cca3);
}

/** The bunny, its parade, the eggs and the fox. Knows nothing about drawing or input devices. */
export class ParadeSim {
  position: Vec3;
  /** Direction of the last hop, a unit vector along the ground. */
  heading: Vec3;
  /** 0 standing, 1 at full speed. */
  pace = 0;
  boost = 0;
  afloat = false;
  /** Steps hopped so far. */
  way = 0;
  elapsed = 0;
  score = 0;
  /** Points for the chicks that reached the island. */
  bonus = 0;
  phase: "play" | "finale" | "over" = "play";
  finale = 0;
  readonly quests: Quest[] = [];
  readonly eggs: Egg[] = [];
  readonly chicks: Chick[] = [];
  readonly carrots: Carrot[] = [];
  fox: Fox | null = null;
  /** Chicks the fox got away with. */
  lost = 0;
  readonly total: number;
  readonly rule: Rules;
  private readonly plan: { code: string; clue: Clue }[] = [];
  private readonly random: () => number;
  private readonly trail: { d: number; at: Vec3 }[] = [];
  private foxClock: number;
  private chickId = 0;
  private events: SimEvent[] = [];

  constructor(readonly world: World, readonly difficulty: Difficulty, seed: string, readonly options: { practice?: boolean; only?: ReadonlySet<string>; recent?: Recent } = {}) {
    this.random = createSeededRandom(`chick-parade:${seed}`);
    this.rule = RULES[difficulty];
    this.foxClock = options.practice ? 0 : this.rule.fox[0];
    const spots = spotsFor(world), pool = poolFor(world, difficulty), { only } = options;
    // Practising mistakes asks for these countries only; the golden egg comes along if it was one of them.
    const asked = only ? pool.filter((code) => only.has(code)) : pickFresh(pool, (code) => code, EGGS - 1, this.random, options.recent);
    const start = this.pick(pool.filter((code) => !asked.includes(code))) ?? "DEU";
    this.position = at(this.pick(spots.get(start)!)!);
    this.heading = eastOf(this.position);
    this.afloat = false;
    this.trail.push({ d: -1, at: this.position }, { d: 0, at: this.position });
    this.layEggs(this.route(asked), pool);
    const golden = !only || only.has(EASTER_ISLAND);
    if (golden) this.plan.push({ code: EASTER_ISLAND, clue: "golden" });
    this.total = Math.max(1, this.plan.length);
    for (let i = 0; i < 16; i++) this.carrots.push({ id: i, at: this.meadow(), back: 0 });
    this.nextQuest();
  }

  get quest(): Quest { return this.quests[this.quests.length - 1]; }
  get target(): Egg { return this.eggs.find((egg) => egg.code === this.quest.code)!; }
  get place(): LatLng { return toLatLng(this.position); }
  get boosting() { return this.boost > 0 && this.pace > 0.5; }
  get correct() { return this.quests.filter((q) => q.done?.good).length; }
  /** Shows the way after a mistake, and depending on the level after a while. */
  get arrowOn(): boolean {
    const { quest } = this;
    if (this.phase !== "play" || quest.done) return false;
    if (quest.late || (quest.wrong.length > 0 && this.rule.arrow < 1)) return true;
    const waited = this.options.practice ? this.clock / 9 : 1 - quest.left / quest.time;
    return this.rule.arrow < 1 && waited >= this.rule.arrow;
  }
  /** Seconds since the question came up. */
  clock = 0;

  drain(): SimEvent[] { const list = this.events; this.events = []; return list; }

  private pick<T>(list: readonly T[]): T | undefined { return list[Math.floor(this.random() * list.length)]; }

  /** Order of the questions: never next door, never all the way round the planet. */
  private route(codes: string[]): string[] {
    const spots = spotsFor(this.world), left = [...codes], order: string[] = [];
    let here = this.position;
    while (left.length) {
      const legs = left.map((code) => ({ code, there: at(spots.get(code)![0]) })).map((o) => ({ ...o, steps: travel(here, o.there) })).sort((a, b) => a.steps - b.steps);
      const good = legs.filter((leg) => leg.steps >= 34 && leg.steps <= 165);
      const next = this.pick(good) ?? legs.find((leg) => leg.steps >= 34) ?? legs[0];
      order.push(next.code);
      left.splice(left.indexOf(next.code), 1);
      here = next.there;
    }
    return order;
  }

  /** Puts an egg somewhere roomy in the country, away from all others. */
  private lay(code: string, golden = false): boolean {
    const spots = golden ? [{ ...EASTER, room: 2 }] : shuffle(spotsFor(this.world).get(code) ?? [], this.random);
    for (const spot of spots) {
      const place = at(spot);
      if (!golden && (stepsApart(place, this.position) < 9 || this.eggs.some((egg) => stepsApart(place, egg.at) < TOUCH * 2.5))) continue;
      this.eggs.push({ code, at: place, style: Math.floor(this.random() * 4096), named: false, under: false, golden, open: false });
      return true;
    }
    return false;
  }

  private layEggs(asked: string[], pool: string[]) {
    const spots = spotsFor(this.world), kinds: Clue[] = ["name", "capital", "flag"];
    this.lay(EASTER_ISLAND, true);
    asked.forEach((code) => {
      // Without room beside another egg the country has to wait for another run.
      if (!this.lay(code) && !this.options.only) return;
      if (!this.eggs.some((egg) => egg.code === code)) { const spot = spots.get(code)![0]; this.eggs.push({ code, at: at(spot), style: Math.floor(this.random() * 4096), named: false, under: false, golden: false, open: false }); }
      const clue = this.rule.riddles && this.plan.length > 0 ? kinds[Math.floor(this.random() * 3)] : "name";
      this.plan.push({ code, clue: clue === "capital" && !getCountryByCca3(code)?.capital ? "name" : clue });
    });
    // Countries that lost their place are replaced, so that every run is complete.
    if (!this.options.only) for (const code of shuffle(pool, this.random)) {
      if (this.plan.length >= EGGS - 1) break;
      if (!this.eggs.some((egg) => egg.code === code) && this.lay(code)) this.plan.push({ code, clue: "name" });
    }
    const others = COUNTRIES.filter((c) => { const spot = spots.get(c.cca3)?.[0]; return c.independent && spot && spot.lat < MAX_LAT - 2 && spot.room / scaleAt(spot.lat, spot.lng) >= 0.95; }).map((c) => c.cca3);
    for (const { code } of [...this.plan]) {
      const home = this.eggs.find((egg) => egg.code === code)!.at;
      const near = others.filter((other) => !this.eggs.some((egg) => egg.code === other)).map((other) => ({ other, steps: stepsApart(home, at(spots.get(other)![0])) })).filter((o) => o.steps < 34).sort((a, b) => a.steps - b.steps).slice(0, this.rule.decoys + 3);
      let laid = this.eggs.filter((egg) => egg.code !== code && stepsApart(home, egg.at) < 34).length;
      for (const { other } of shuffle(near, this.random)) { if (laid >= this.rule.decoys) break; if (this.lay(other)) laid++; }
    }
    for (const code of shuffle(others, this.random)) { if (this.eggs.length >= this.rule.eggs) break; if (!this.eggs.some((egg) => egg.code === code)) this.lay(code); }
  }

  /** A free place on land for a carrot. */
  private meadow(): Vec3 {
    for (let tries = 0; tries < 60; tries++) {
      const lat = Math.asin(this.random() * 1.62 - 0.76) / DEG, lng = this.random() * 360 - 180, place = toVec3(lat, lng);
      if (isLand(this.world, lat, lng) && lat < 66 && this.eggs.every((egg) => stepsApart(place, egg.at) > 6) && this.carrots.every((c) => angleBetween(c.at, place) > 14 * DEG)) return place;
    }
    return toVec3(20, 20);
  }

  private nextQuest() {
    const next = this.plan[this.quests.length];
    if (!next) { this.end(); return; }
    this.eggs.forEach((egg) => { egg.named = false; });
    const steps = travel(this.position, this.eggs.find((egg) => egg.code === next.code)!.at), golden = next.clue === "golden";
    const time = this.options.practice ? Infinity : this.rule.think + (golden ? 4 : 0) + (steps / SPEED) * this.rule.slack;
    this.quests.push({ code: next.code, clue: next.clue, time, left: time, wrong: [], late: false });
    this.clock = 0;
    this.events.push({ type: "quest", quest: this.quest });
  }

  private end() {
    this.phase = "over";
    this.events.push({ type: "over" });
  }

  update(dt: number, input: Input) {
    if (this.phase === "over") return;
    // Small slices keep fast hops from jumping over an egg.
    for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= 1 / 60) this.slice(Math.min(rest, 1 / 60), input);
  }

  private slice(dt: number, input: Input) {
    if (this.phase === "over") return;
    if (this.phase === "finale") {
      this.finale += dt;
      this.pace = damp(this.pace, 0, 8, dt);
      if (this.finale >= FINALE_SECONDS) this.end();
      return;
    }
    this.elapsed += dt;
    this.clock += dt;
    this.move(dt, input);
    this.follow();
    this.touch();
    if (this.phase !== "play") return;
    this.tick(dt);
    this.hunt(dt);
    this.graze(dt);
  }

  private move(dt: number, input: Input) {
    let wish: Vec3 | null = null;
    if (input.way && Math.hypot(...input.way) > 0.01) {
      const e = eastOf(this.position), n = northOf(this.position), [x, y] = input.way;
      wish = normalize([e[0] * x + n[0] * y, e[1] * x + n[1] * y, e[2] * x + n[2] * y]);
    } else if (input.goal) {
      if (stepsApart(this.position, input.goal) < 0.9) this.events.push({ type: "arrived" }); else wish = this.around(input.goal);
    }
    this.boost = Math.max(0, this.boost - dt);
    this.pace = damp(this.pace, wish ? 1 : 0, wish ? 12 : 16, dt);
    if (wish) {
      // Turns on the spot, but softly enough to look alive.
      const angle = Math.atan2(dot(cross(this.heading, wish), this.position), dot(this.heading, wish));
      this.heading = normalize(rotateAround(this.heading, this.position, clamp(angle, -14 * dt, 14 * dt)));
    }
    if (this.pace < 0.02) { this.pace = 0; return; }
    const steps = SPEED * this.pace * (this.boost > 0 ? BOOST : 1) * dt, angle = steps * scaleHere(this.position) * DEG;
    const c = Math.cos(angle), s = Math.sin(angle), p = this.position, h = this.heading;
    let next = normalize([p[0] * c + h[0] * s, p[1] * c + h[1] * s, p[2] * c + h[2] * s]);
    const place = toLatLng(next);
    if (place.lat > MAX_LAT || place.lat < MIN_LAT) next = toVec3(clamp(place.lat, MIN_LAT, MAX_LAT), place.lng);
    this.position = next;
    this.heading = wayTo(next, [next[0] + h[0] * c - p[0] * s, next[1] + h[1] * c - p[1] * s, next[2] + h[2] * c - p[2] * s]);
    this.way += steps;
    if (this.way - this.trail[this.trail.length - 1].d > 0.3) this.trail.push({ d: this.way, at: next });
    if (this.trail.length > 4000) this.trail.splice(0, 1500);
    const spot = toLatLng(next), afloat = !isLand(this.world, spot.lat, spot.lng);
    if (afloat !== this.afloat) { this.afloat = afloat; this.events.push({ type: afloat ? "splash" : "land", at: next }); }
  }

  /** The way to a goal: around the pole and around eggs that are not meant. */
  private around(goal: Vec3): Vec3 {
    const { lat } = this.place;
    let straight = wayTo(this.position, goal);
    const along = clamp((Math.abs(lat) - 57) / 8, 0, 1);
    if (along && straight[1] * Math.sign(lat) > 0) {
      const e = eastOf(this.position), side = (dot(goal, e) >= 0 ? 1 : -1) * along, rest = 1 - along;
      straight = normalize([straight[0] * rest + e[0] * side, straight[1] * rest + e[1] * side, straight[2] * rest + e[2] * side]);
    }
    const far = stepsApart(this.position, goal);
    let turn = 0, nearest = 12;
    for (const egg of this.eggs) {
      if (egg.open || Math.abs(egg.at[0] - this.position[0]) > 0.25 || stepsApart(egg.at, goal) < TOUCH + 0.6) continue;
      const gap = stepsApart(this.position, egg.at);
      if (gap > nearest || gap > far + TOUCH) continue;
      const way = wayTo(this.position, egg.at);
      if (dot(way, straight) <= 0) continue;
      const side = dot(cross(straight, way), this.position), miss = Math.abs(side) * gap, room = TOUCH * (egg.golden ? 1.4 : 1) * 1.3;
      if (miss > room) continue;
      nearest = gap;
      turn = (side > 0 ? -1 : 1) * clamp((room * 1.25 - miss) / Math.max(gap, 1) + 0.12, 0, 1.45);
    }
    return turn ? rotateAround(straight, this.position, turn) : straight;
  }

  /** Point and direction on the path the bunny has hopped. */
  onTrail(d: number): { at: Vec3; toward: Vec3 } {
    const { trail } = this, last = trail[trail.length - 1];
    if (d >= last.d) { const rest = this.way - last.d; return rest > 1e-4 ? { at: slerp(last.at, this.position, clamp((d - last.d) / rest, 0, 1)), toward: wayTo(last.at, this.position) } : { at: this.position, toward: this.heading }; }
    let low = 0, high = trail.length - 1;
    while (high - low > 1) { const middle = (low + high) >> 1; if (trail[middle].d <= d) low = middle; else high = middle; }
    const a = trail[low], b = trail[high], t = clamp((d - a.d) / (b.d - a.d || 1), 0, 1);
    return { at: slerp(a.at, b.at, t), toward: angleBetween(a.at, b.at) > 1e-7 ? wayTo(a.at, b.at) : this.heading };
  }

  private follow() {
    this.chicks.forEach((chick, i) => {
      const d = this.way - (i + 1) * GAP - 0.6;
      chick.waiting = d < chick.from;
      const point = this.onTrail(Math.max(d, chick.from));
      chick.at = point.at;
      if (!chick.waiting) chick.toward = point.toward;
      const { lat, lng } = toLatLng(chick.at);
      chick.afloat = !isLand(this.world, lat, lng);
    });
  }

  private touch() {
    const { quest } = this;
    for (const egg of this.eggs) {
      if (egg.open) continue;
      const close = Math.abs(egg.at[0] - this.position[0]) < 0.12 && Math.abs(egg.at[1] - this.position[1]) < 0.12 && stepsApart(egg.at, this.position) < TOUCH * (egg.golden ? 1.4 : 1);
      if (!close) { egg.under = false; continue; }
      if (egg.under) continue;
      egg.under = true;
      if (egg.code === quest.code) { this.hatch(egg); return; }
      // Whoever has just opened an egg may still be running into the next one.
      if (egg.golden || quest.wrong.includes(egg.code) || (this.clock < START && this.quests.length > 1)) continue;
      egg.named = true;
      quest.wrong.push(egg.code);
      quest.left = Number.isFinite(quest.left) ? Math.max(0.01, quest.left - quest.time * 0.2) : quest.left;
      this.events.push({ type: "wrong", quest, egg });
    }
  }

  private hatch(egg: Egg) {
    const { quest } = this, level = DIFFICULTY_MULTIPLIER[this.difficulty];
    const good = !quest.late && quest.wrong.length === 0;
    const speed = Number.isFinite(quest.time) ? Math.round(50 * clamp(quest.left / quest.time / 0.7, 0, 1)) : 0;
    const points = good ? Math.round((100 + speed + 10 * Math.min(11, this.chicks.length)) * level) : quest.late ? 0 : Math.round(40 * level);
    quest.done = { good, points };
    this.score += points;
    egg.open = true;
    const chick: Chick = { id: this.chickId++, code: egg.code, style: egg.style, from: this.way, at: egg.at, toward: this.heading, afloat: false, waiting: true };
    if (egg.golden) {
      this.bonus = Math.round(25 * level) * this.chicks.length;
      this.score += this.bonus;
      if (this.fox?.loot) this.lost++;
      this.fox = null;
      this.phase = "finale";
      this.events.push({ type: "hatch", quest, chick, at: egg.at }, { type: "finale" });
      return;
    }
    this.chicks.push(chick);
    this.events.push({ type: "hatch", quest, chick, at: egg.at });
    this.nextQuest();
  }

  private tick(dt: number) {
    const { quest } = this;
    if (quest.late || !Number.isFinite(quest.left)) return;
    quest.left = Math.max(0, quest.left - dt);
    if (quest.left > 0) return;
    quest.late = true;
    this.events.push({ type: "late", quest });
  }

  private graze(dt: number) {
    for (const carrot of this.carrots) {
      if (carrot.back > 0) { carrot.back -= dt; if (carrot.back <= 0) { carrot.back = 0; carrot.at = this.meadow(); } continue; }
      if (Math.abs(carrot.at[0] - this.position[0]) > 0.1 || stepsApart(carrot.at, this.position) > TOUCH) continue;
      carrot.back = 9;
      this.boost = BOOST_SECONDS;
      this.events.push({ type: "carrot", at: carrot.at });
    }
  }

  // ── The fox ──

  /** One hop over land towards a direction, sideways if water is in the way. False if there is no way. */
  private trot(fox: Fox, wish: Vec3, speed: number, dt: number): boolean {
    const scale = scaleHere(fox.at), angle = SPEED * speed * dt * scale * DEG;
    for (const turn of [0, 35, -35, 70, -70, 105, -105]) {
      const way = turn ? rotateAround(wish, fox.at, turn * DEG) : wish;
      const probe = (far: number) => { const c = Math.cos(far), s = Math.sin(far); return normalize([fox.at[0] * c + way[0] * s, fox.at[1] * c + way[1] * s, fox.at[2] * c + way[2] * s]); };
      const ahead = toLatLng(probe(1.6 * scale * DEG)), next = toLatLng(probe(angle));
      if (!isLand(this.world, ahead.lat, ahead.lng) || !isLand(this.world, next.lat, next.lng) || ahead.lat > MAX_LAT - 1) continue;
      fox.at = probe(angle);
      fox.toward = wayTo(fox.at, probe(angle + 0.02));
      return true;
    }
    return false;
  }

  private hunt(dt: number) {
    const [first, again] = this.rule.fox, last = this.chicks[this.chicks.length - 1];
    if (!first || this.options.practice) return;
    if (!this.fox) {
      // Only a parade on the move attracts him, and the last leg belongs to the bunny.
      if (!last || last.waiting || last.afloat || this.quest.clue === "golden") return;
      this.foxClock -= dt;
      if (this.foxClock > 0) return;
      this.foxClock = 1;
      const den = this.den(last.at);
      if (!den) return;
      this.fox = { at: den, toward: wayTo(den, last.at), state: "stalk", clock: 14, loot: null };
      this.events.push({ type: "fox", at: den });
      return;
    }
    const { fox } = this, bunny = stepsApart(fox.at, this.position);
    fox.clock -= dt;
    const facing = this.pace > 0.4 && dot(this.heading, wayTo(this.position, fox.at)) > 0.5;
    if (fox.state === "carry") {
      if (bunny < TOUCH + 1.2) {
        const chick = { ...fox.loot!, from: this.way, waiting: true };
        this.chicks.push(chick);
        this.events.push({ type: "rescued", code: chick.code, at: fox.at });
        this.scare(fox);
        return;
      }
      if (!this.trot(fox, this.awayFrom(fox), 0.84, dt)) fox.clock -= dt * 0.5;
      if (fox.clock <= 0) { this.lost++; this.events.push({ type: "lost", code: fox.loot!.code, at: fox.at }); this.leave(again); }
      return;
    }
    if (fox.state === "flee") {
      this.trot(fox, this.awayFrom(fox), 1.35, dt);
      if (fox.clock <= 0) this.leave(again);
      return;
    }
    if (facing && bunny < 8.5) { this.events.push({ type: "scared", at: fox.at }); this.scare(fox); return; }
    if (!last || fox.clock <= 0) { fox.state = "flee"; fox.clock = 2; return; }
    if (stepsApart(fox.at, last.at) < 2.6 && !last.afloat) {
      this.chicks.pop();
      fox.state = "carry";
      fox.loot = last;
      fox.clock = 8;
      this.events.push({ type: "snatched", code: last.code, at: fox.at });
      return;
    }
    // He cannot swim: at the shore he sits down and looks after them.
    fox.state = this.trot(fox, wayTo(fox.at, last.at), this.rule.foxSpeed, dt) ? "stalk" : "wait";
    if (fox.state === "wait") { fox.toward = wayTo(fox.at, last.at); fox.clock -= dt * 1.5; }
  }

  private scare(fox: Fox) { fox.state = "flee"; fox.clock = 2.4; fox.loot = null; }
  private leave(again: number) { this.fox = null; this.foxClock = again * (0.8 + this.random() * 0.4); }
  private awayFrom(fox: Fox): Vec3 { const to = wayTo(fox.at, this.position); return [-to[0], -to[1], -to[2]]; }

  /** A hiding place out of sight, with dry land all the way to the chick. */
  private den(chick: Vec3): Vec3 | null {
    const scale = scaleHere(chick);
    for (let tries = 0; tries < 24; tries++) {
      const way = rotateAround(northOf(chick), chick, this.random() * Math.PI * 2), far = (27 + this.random() * 12) * scale * DEG;
      if (dot(way, wayTo(chick, this.position)) > 0.4 && stepsApart(chick, this.position) > 2) continue;
      let dry = true;
      for (let i = 1; i <= 9 && dry; i++) { const p = toLatLng(this.ahead(chick, way, (far * i) / 9)); dry = isLand(this.world, p.lat, p.lng) && Math.abs(p.lat) < MAX_LAT - 3; }
      if (dry) return this.ahead(chick, way, far);
    }
    return null;
  }
  private ahead(p: Vec3, way: Vec3, far: number): Vec3 { const c = Math.cos(far), s = Math.sin(far); return normalize([p[0] * c + way[0] * s, p[1] * c + way[1] * s, p[2] * c + way[2] * s]); }
}

/** Plays by itself, for tests: walks to the right egg. */
export const autoplay = (sim: ParadeSim): Input => ({ way: null, goal: sim.target.at });

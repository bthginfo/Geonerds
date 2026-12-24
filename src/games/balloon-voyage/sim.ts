import type { Difficulty } from "@/lib/types";
import { streakBonus } from "@/games/season-kit";
import { BALLOON, CEILING, CLEAR, cloudY, type Card, type Course, type Gate } from "./course";
import { groundAt, isWater } from "./route-data";

/** All movement happens in steps of this length, whatever the frame rate. */
export const STEP = 1 / 120;
export const MAX_LIVES = 3;
export const POINTS = { ring: 100, star: 4, card: 20, arrival: 50 } as const;

/** Wind at the start and after RAMP seconds in the air. */
export const WIND: Record<Difficulty, readonly [number, number]> = { easy: [0.98, 1.1], medium: [1.02, 1.18], hard: [1.06, 1.25] };
const RAMP = 80;
const RISE = 32, SINK = 25, HEAT_UP = 0.2, COOL = 0.5, INERTIA = 0.4;
/** Closing speed with the ground above which a landing hurts. */
export const HARD_LANDING: Record<Difficulty, number> = { easy: 20.5, medium: 18, hard: 16 };
const LANDING = 3.2;

export type Phase = "ready" | "fly" | "land" | "done" | "sink" | "over";
export type SimEvent =
  | { type: "lift" }
  | { type: "gate"; gate: Gate; picked: number; ok: boolean; points: number }
  | { type: "star"; index: number; t: number; y: number }
  | { type: "card"; card: Card }
  | { type: "hit"; cause: "ground" | "water" | "cloud" }
  | { type: "bounce"; water: boolean; speed: number }
  | { type: "landing" }
  | { type: "arrive"; points: number; early: boolean }
  | { type: "over" };

export interface Mark { gate: Gate; picked: number; ok: boolean }
export interface Carry { lives: number; streak: number; best: number; flown: number }

export class BalloonSim {
  t: number; y: number; vy = 0; heat = 0;
  /** Seconds in the air, over all flights of a voyage. */
  flown: number;
  clock = 0;
  phase: Phase = "ready";
  lives: number; streak: number; best: number;
  score = 0;
  marks: Mark[] = [];
  cards: Card[] = [];
  /** Seconds left in which nothing can hurt. */
  safe = 0;
  burning = false;
  events: SimEvent[] = [];
  /** Index of the next border. */
  next = 0;
  /** Ring that has caught the balloon just before a border. */
  caught = -1;
  readonly starTaken: Uint8Array;
  readonly cardTaken: Uint8Array;
  private drag = 1;
  private ramp = 0;
  private rest = 0;
  private scrape = 0;
  private from = 0;
  private last = { t: 0, y: 0 };

  constructor(readonly course: Course, readonly multiplier: number, readonly practice = false, carry?: Partial<Carry>) {
    this.t = course.begin;
    this.y = course.begin > 0 ? course.flow(course.begin) : groundAt(course.route, course.begin);
    this.lives = carry?.lives ?? MAX_LIVES;
    this.streak = carry?.streak ?? 0;
    this.best = carry?.best ?? 0;
    this.flown = carry?.flown ?? 0;
    this.starTaken = new Uint8Array(course.stars.length);
    this.cardTaken = new Uint8Array(course.cards.length);
    while (this.next < course.gates.length && course.gates[this.next].t <= this.t) this.next++;
    this.last = { t: this.t, y: this.y };
  }

  /** Route seconds per second right now. */
  get pace() {
    const [slow, fast] = WIND[this.course.difficulty], share = Math.min(1, this.flown / RAMP);
    return (slow + (fast - slow) * share) * this.drag * this.ramp;
  }

  /** Position between two steps, for drawing. */
  get view() {
    const f = this.rest / STEP;
    return { t: this.last.t + (this.t - this.last.t) * f, y: this.last.y + (this.y - this.last.y) * f };
  }

  /** Moves on by real time. The remainder waits for the next frame. */
  advance(seconds: number) {
    this.rest += Math.max(0, Math.min(0.25, seconds));
    while (this.rest >= STEP) { this.rest -= STEP; this.step(); }
  }

  step() {
    this.last.t = this.t; this.last.y = this.y;
    if (this.phase === "done" || this.phase === "over") return;
    if (this.phase === "ready") {
      if (!this.burning) return;
      this.phase = "fly"; this.vy = 6; this.events.push({ type: "lift" });
    }
    const { route } = this.course;
    this.clock += STEP; this.flown += STEP;
    this.safe = Math.max(0, this.safe - STEP);
    this.scrape = Math.max(0, this.scrape - STEP);
    this.ramp = Math.min(1, this.ramp + STEP / 1.5);
    this.drag += (1 - this.drag) * (STEP / 0.8);

    const burn = this.burning && this.phase === "fly";
    this.heat += burn ? (1 - this.heat) * (STEP / HEAT_UP) : -this.heat * (STEP / COOL);
    let wish = -SINK + (RISE + SINK) * this.heat;
    if (this.phase === "sink") wish = -13;
    this.vy += (wish - this.vy) * (STEP / INERTIA);

    if (this.phase === "land") this.approach();
    else {
      this.pull();
      this.t += this.pace * STEP;
      this.y += this.vy * STEP;
      if (this.y > CEILING) { this.y += (CEILING - this.y) * Math.min(1, STEP * 14); if (this.vy > 0) this.vy *= 1 - STEP * 9; }
      this.touch();
    }
    if (this.phase === "fly") { this.meet(); this.cross(); }

    if (this.phase === "fly" && this.t >= this.course.end && this.course.end < route.total) { this.phase = "done"; this.events.push({ type: "arrive", points: 0, early: true }); }
    if (this.phase === "fly" && this.t >= route.total - LANDING && this.next >= this.course.gates.length) { this.phase = "land"; this.from = this.y; this.events.push({ type: "landing" }); }
  }

  /** The last seconds fly themselves: down to the place where the journey ends. */
  private approach() {
    const { route } = this.course, left = Math.max(0, route.total - this.t), goal = groundAt(route, route.total);
    const share = Math.min(1, left / LANDING), ease = share * share * (3 - 2 * share), speed = Math.min(this.pace, Math.max(0.05, left / 1.15));
    this.t = Math.min(route.total, this.t + speed * STEP);
    const before = this.y;
    this.y = Math.max(groundAt(route, this.t) + (left > 0.4 ? 1.2 * Math.min(1, left) : 0), goal + (this.from - goal) * ease);
    this.vy = (this.y - before) / STEP;
    if (left < 0.03) {
      this.t = route.total; this.y = goal; this.vy = 0; this.phase = "done";
      const points = this.practice ? 0 : POINTS.arrival * this.lives * this.multiplier;
      this.score += points;
      this.events.push({ type: "arrive", points, early: false });
    }
  }

  /** In front of a border the wind draws the balloon into the nearest ring, so that every border is an answer. */
  private pull() {
    const gate = this.course.gates[this.next];
    if (this.phase !== "fly" || !gate) return;
    const left = (gate.t - this.t) / Math.max(0.35, this.pace), REACH = 0.62;
    if (left > REACH) { this.caught = -1; return; }
    if (this.caught < 0 || left > 0.34) this.caught = nearestRing(gate, this.y + BALLOON.centre);
    const goal = gate.rings[this.caught].y - BALLOON.centre, need = (goal - this.y) / Math.max(0.05, left), grip = Math.min(1, ((REACH - left) / REACH) * 1.6);
    // Inside the hoop there is room to breathe; the pull only grows with the distance.
    const off = Math.abs(goal - this.y), firm = Math.min(1, off / 4);
    this.vy += (need - this.vy) * grip * firm * Math.min(1, STEP * 26);
  }

  private touch() {
    const { route, difficulty } = this.course, ahead = 0.05, ground = Math.max(groundAt(route, this.t - ahead), groundAt(route, this.t + ahead));
    if (this.y > ground) return;
    if (this.phase === "sink") { this.y = ground; this.vy = 0; this.phase = "over"; this.events.push({ type: "over" }); return; }
    const slope = ((groundAt(route, this.t + ahead) - groundAt(route, this.t - ahead)) / (2 * ahead)) * this.pace, closing = slope - this.vy, water = isWater(route, this.t);
    this.y = ground;
    if (closing > HARD_LANDING[difficulty] + (water ? 2.5 : 0) && this.safe <= 0) { this.hurt(water ? "water" : "ground"); return; }
    if (this.scrape <= 0) { this.events.push({ type: "bounce", water, speed: closing }); this.drag = Math.min(this.drag, 0.62); this.scrape = 0.35; }
    this.vy = Math.max(this.vy, Math.max(0, slope) + 5 + Math.min(12, Math.max(0, closing) * 0.45));
  }

  private hurt(cause: "ground" | "water" | "cloud") {
    this.events.push({ type: "hit", cause });
    this.safe = 2.1; this.streak = 0; this.drag = Math.min(this.drag, 0.55);
    this.vy = cause === "cloud" ? this.vy * 0.2 : 27; this.heat = cause === "cloud" ? this.heat * 0.5 : 0.75;
    this.lose();
  }

  private lose() {
    if (this.practice) return;
    this.lives = Math.max(0, this.lives - 1);
    if (this.lives === 0) { this.phase = "sink"; this.burning = false; }
  }

  /** Clouds, stars and postcards. */
  private meet() {
    const { clouds, stars, cards } = this.course, middle = this.y + 10.6;
    if (this.safe <= 0) for (const cloud of clouds) {
      if (cloud.t < this.t - 0.6) continue;
      if (cloud.t > this.t + 0.6) break;
      const dx = (cloud.t - this.t) / (cloud.rx * 0.8 + 0.09), dy = (cloudY(cloud, this.clock) - middle) / (cloud.ry * 0.76 + 6.2);
      if (dx * dx + dy * dy < 1) { this.hurt("cloud"); return; }
    }
    stars.forEach((star, index) => {
      if (this.starTaken[index] || Math.abs(star.t - this.t) > 0.2 || Math.abs(star.y - (this.y + 9.5)) > 11.5) return;
      this.starTaken[index] = 1;
      if (!this.practice) this.score += POINTS.star * this.multiplier;
      this.events.push({ type: "star", index, t: star.t, y: star.y });
    });
    cards.forEach((card, index) => {
      if (this.cardTaken[index] || Math.abs(card.t - this.t) > 0.22 || Math.abs(card.y - (this.y + 9.5)) > 13) return;
      this.cardTaken[index] = 1; this.cards.push(card);
      if (!this.practice) this.score += POINTS.card * this.multiplier;
      this.events.push({ type: "card", card });
    });
  }

  private cross() {
    const gate = this.course.gates[this.next];
    if (!gate || this.t < gate.t) return;
    const picked = nearestRing(gate, this.y + BALLOON.centre), ok = picked === gate.right;
    const points = ok && !this.practice ? (POINTS.ring + streakBonus(this.streak)) * this.multiplier : 0;
    this.next++; this.caught = -1;
    this.marks.push({ gate, picked, ok });
    this.score += points;
    this.streak = ok ? this.streak + 1 : 0;
    this.best = Math.max(this.best, this.streak);
    this.events.push({ type: "gate", gate, picked, ok, points });
    if (!ok) { this.safe = Math.max(this.safe, 1.5); this.lose(); }
  }

  drain() { const { events } = this; this.events = []; return events; }
  get carry(): Carry { return { lives: this.lives, streak: this.streak, best: this.best, flown: this.flown }; }
}

export function nearestRing(gate: Gate, middle: number) {
  let best = 0;
  gate.rings.forEach((ring, i) => { if (Math.abs(ring.y - middle) < Math.abs(gate.rings[best].y - middle)) best = i; });
  return best;
}

/** Flies like a player who knows every answer: one decision per step, burner on or off. */
export function autopilot(sim: BalloonSim, choose: (gate: Gate) => number = (gate) => gate.right): boolean {
  const { course, t, pace } = sim;
  if (sim.phase === "ready") return true;
  const gate = course.gates[sim.next];
  let goal = course.flow(t + 0.32 * pace);
  if (gate && gate.t - t < CLEAR.before) goal = gate.rings[choose(gate)].y - BALLOON.centre;
  // Never below the next slope, whatever the goal.
  for (let ahead = 0; ahead <= 0.9; ahead += 0.1) goal = Math.max(goal, groundAt(course.route, t + ahead * pace) + 3.2 - ahead * 9);
  return sim.y + sim.vy * 0.36 + (sim.heat - 0.42) * 5 < goal;
}

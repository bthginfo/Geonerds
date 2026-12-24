/**
 * One hole being played: strokes, penalties, where the ball lies. Knows
 * nothing about screens, so the tests and the page run the same rules.
 */
import { MAX_STEPS, MAX_STROKES, SIGHT, STEP, advance, rangeFor, roll, strike, type Ball, type Course, type HoleRow, type Point } from "./physics";

export type Knowledge = "easy" | "medium" | "hard";
export type HolePhase = "aim" | "roll" | "splash" | "done";
export type HoleEvent = "bounce" | "water" | "back" | "rest" | "cup" | "pickedUp";

/** Seconds from the splash until the ball lies at its old place again. */
const BACK_AFTER = 1;

export class HolePlay {
  readonly tee: Point;
  readonly cup: Point;
  phase: HolePhase = "aim";
  ball: Ball;
  /** Where the running or last stroke was played from. */
  lie: Point;
  /** Including penalties. */
  strokes = 0;
  splashes = 0;
  holed = false;
  /** The flag is up: from the start, after the first stroke, or once the ball is close. */
  flag: boolean;
  /** Longest stroke on land, straight from start to end, in units. */
  longest = 0;
  private time = 0;
  private steps = 0;
  private wait = 0;

  constructor(readonly course: Course, readonly hole: HoleRow, readonly level: Knowledge) {
    const [tee, cup] = [course.cities[hole.from], course.cities[hole.to]];
    this.tee = { x: tee[2], y: tee[3] };
    this.cup = { x: cup[2], y: cup[3] };
    this.ball = { ...this.tee, vx: 0, vy: 0 };
    this.lie = { ...this.tee };
    this.flag = level === "easy";
  }

  get par() { return this.hole.par[this.level === "easy" ? 0 : this.level === "medium" ? 1 : 2]; }
  get left() { return Math.sqrt((this.cup.x - this.ball.x) ** 2 + (this.cup.y - this.ball.y) ** 2); }

  /** `power` from 0 to 1. */
  strike(dx: number, dy: number, power: number): boolean {
    if (this.phase !== "aim" || power <= 0 || (!dx && !dy)) return false;
    this.lie = { x: this.ball.x, y: this.ball.y };
    this.ball = strike(this.ball, dx, dy, rangeFor(power));
    this.strokes++;
    this.time = this.steps = 0;
    this.phase = "roll";
    return true;
  }

  /** Lets time pass, in seconds, and tells what happened. */
  step(seconds: number): HoleEvent[] {
    const events: HoleEvent[] = [];
    if (this.phase === "splash" && (this.wait -= seconds) <= 0) {
      this.ball = { ...this.lie, vx: 0, vy: 0 };
      events.push("back");
      this.settle(events);
    }
    if (this.phase !== "roll") return events;
    this.time += seconds;
    while (this.time >= STEP && this.phase === "roll") {
      this.time -= STEP;
      const result = ++this.steps > MAX_STEPS ? "rest" : advance(this.course, this.ball, this.cup);
      if (result === "roll") continue;
      events.push(result);
      if (result === "bounce") continue;
      if (result === "water") {
        this.strokes++;
        this.splashes++;
        this.wait = BACK_AFTER;
        this.phase = "splash";
        continue;
      }
      this.longest = Math.max(this.longest, Math.sqrt((this.ball.x - this.lie.x) ** 2 + (this.ball.y - this.lie.y) ** 2));
      if (result === "cup") { this.holed = true; this.flag = true; this.phase = "done"; } else this.settle(events);
    }
    return events;
  }

  private settle(events: HoleEvent[]) {
    if (this.level === "medium" || (this.level === "hard" && this.left <= SIGHT)) this.flag = true;
    if (this.strokes < MAX_STROKES) { this.phase = "aim"; return; }
    this.strokes = MAX_STROKES;
    this.flag = true;
    this.phase = "done";
    events.push("pickedUp");
  }

  /** What the player gets to see of a stroke before it is played: x, y in course units. */
  preview(dx: number, dy: number, power: number): number[] {
    const range = rangeFor(power), { x, y } = this.ball;
    if (this.level !== "easy") { const share = this.level === "medium" ? 0.55 : 0.35; return [x, y, x + dx * range * share, y + dy * range * share]; }
    // On easy the line bends with the ground, for a good half of the way.
    const { path } = roll(this.course, strike(this.ball, dx, dy, range), null, { every: 4 });
    let length = 0;
    for (let i = 2; i < path.length; i += 2) length += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
    let shown = 0, end = 2;
    while (end < path.length && shown < length * 0.6) { shown += Math.hypot(path[end] - path[end - 2], path[end + 1] - path[end - 1]); end += 2; }
    return path.slice(0, end);
  }
}

export type Compass = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
/** y grows to the south, as on the screen. */
export const compass = (dx: number, dy: number): Compass => (["e", "se", "s", "sw", "w", "nw", "n", "ne"] as const)[Math.round(Math.atan2(dy, dx) / (Math.PI / 4) + 8) % 8];

/** Kilometres as one would say them: rougher the longer they are. */
export function roughKm(km: number): number {
  const step = km < 20 ? 1 : km < 100 ? 5 : km < 1000 ? 10 : 50;
  return Math.max(1, Math.round(km / step) * step);
}

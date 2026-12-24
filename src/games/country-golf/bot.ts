/**
 * A player for the data script and the tests: it proves that every hole can be
 * played and sets par. Not part of the game itself.
 */
import type { Course, Point } from "./physics";

const CELL = 3;

export interface Way { cols: number; rows: number; length: Float32Array }
export interface Shot { dx: number; dy: number; range: number }
/** Unsteady hands: spread of the direction in radians and of the power as a share. */
export interface Hands { aim: number; power: number }
export interface Played { strokes: number; holed: boolean; water: number; shots: Shot[] }
export type Knowledge = "easy" | "medium" | "hard";

/** Node cannot resolve the import without a file ending, and the compiler does not want one: so the physics are handed in. */
export function createBot({ MAX_RANGE, MAX_STROKES, SIGHT, WATER, groundAt, roll, strike }: typeof import("./physics")) {
  /** How far it is over land to the cup, from everywhere. */
  function wayTo(course: Course, cup: Point): Way {
    const cols = Math.ceil(course.cols / CELL), rows = Math.ceil(course.rows / CELL), length = new Float32Array(cols * rows).fill(Infinity);
    const start = Math.floor(cup.y / CELL) * cols + Math.floor(cup.x / CELL), queue: number[][] = [[start]];
    length[start] = 0;
    // Buckets by whole cells are exact enough for a rule of thumb.
    for (let at = 0; at < queue.length; at++) for (const i of queue[at] ?? []) {
      if (Math.floor(length[i]) !== at) continue;
      const x = i % cols, y = (i - x) / cols;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * cols + nx;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows || groundAt(course, (nx + 0.5) * CELL, (ny + 0.5) * CELL) === WATER) continue;
        const next = length[i] + (dx && dy ? 1.4142 : 1);
        if (next < length[j] - 1e-6) { length[j] = next; (queue[Math.floor(next)] ??= []).push(j); }
      }
    }
    return { cols, rows, length };
  }

  function wayFrom(way: Way, x: number, y: number): number {
    const col = Math.floor(x / CELL), row = Math.floor(y / CELL);
    let best = Infinity;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = col + dx, r = row + dy;
      if (c >= 0 && r >= 0 && c < way.cols && r < way.rows) best = Math.min(best, way.length[r * way.cols + c] + Math.hypot(dx, dy));
    }
    return best * CELL;
  }

  const turned = (dx: number, dy: number, angle: number) => { const c = Math.cos(angle), s = Math.sin(angle); return { dx: dx * c - dy * s, dy: dx * s + dy * c }; };
  const FAN = [0, 3, -3, 6, -6, 10, -10, 16, -16, 24, -24, 36, -36, 52, -52, 75, -75, 105, -105, 150].map((d) => (d * Math.PI) / 180);
  /** Rough number of strokes from a distance, for a careful player. */
  const strokesFrom = (length: number) => (Number.isFinite(length) ? 0.8 + 0.3 * Math.min(1, length / 40) + length / 135 : 9);

  /** The best stroke it can think of. `cup` is where it believes the hole to be. */
  function plan(course: Course, way: Way, ball: Point, cup: Point, hands: Hands): Shot {
    const straight = { dx: cup.x - ball.x, dy: cup.y - ball.y }, direct = Math.hypot(straight.dx, straight.dy), here = strokesFrom(wayFrom(way, ball.x, ball.y));
    // Besides the straight line: where the way over land leads after a while.
    const aims = [{ ...straight, far: direct }];
    let x = ball.x, y = ball.y;
    for (let step = 1; step <= 75; step++) {
      let best = wayFrom(way, x, y), bx = x, by = y;
      for (let a = 0; a < 16; a++) { const px = x + Math.cos((a * Math.PI) / 8) * CELL, py = y + Math.sin((a * Math.PI) / 8) * CELL, d = groundAt(course, px, py) === WATER ? Infinity : wayFrom(way, px, py); if (d < best) { best = d; bx = px; by = py; } }
      if (bx === x && by === y) break;
      x = bx; y = by;
      if (step % 25 === 0) { const far = Math.hypot(x - ball.x, y - ball.y); if (far > 20) aims.push({ dx: x - ball.x, dy: y - ball.y, far }); }
    }
    const worth = (shot: Shot) => {
      const end = roll(course, strike(ball, shot.dx, shot.dy, shot.range), cup);
      return end.end === "cup" ? 1 : end.end === "water" ? 2 + here : 1 + strokesFrom(wayFrom(way, end.x, end.y));
    };
    const shots: { shot: Shot; value: number }[] = [];
    aims.forEach((aim, k) => {
      for (const angle of k ? FAN.slice(0, 9) : FAN) for (const share of k ? [0.85, 1.05, 1.3] : [0.7, 0.9, 1.05, 1.2, 1.45, 1.8]) {
        const range = Math.min(MAX_RANGE, aim.far * share), shot = { ...turned(aim.dx, aim.dy, angle), range };
        shots.push({ shot, value: worth(shot) });
      }
    });
    shots.sort((a, b) => a.value - b.value);
    let best = shots[0].shot, least = Infinity;
    for (const { shot, value } of shots.slice(0, 7)) {
      let sum = value * 2;
      for (const [a, p] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sum += worth({ ...turned(shot.dx, shot.dy, a * hands.aim), range: Math.min(MAX_RANGE, shot.range * (1 + p * hands.power)) });
      if (sum < least) { least = sum; best = shot; }
    }
    return best;
  }

  /** Plays a hole without a tremor and without doubt: the proof that it can be done. */
  function solve(course: Course, tee: Point, cup: Point, tidy = (shot: Shot) => shot): Played {
    const way = wayTo(course, cup), ball = { x: tee.x, y: tee.y }, shots: Shot[] = [];
    let strokes = 0, water = 0;
    while (strokes < MAX_STROKES) {
      const shot = tidy(plan(course, way, ball, cup, { aim: 0.02, power: 0.04 })), end = roll(course, strike(ball, shot.dx, shot.dy, shot.range), cup);
      shots.push(shot);
      strokes++;
      if (end.end === "cup") return { strokes, holed: true, water, shots };
      if (end.end === "water") { strokes++; water++; } else { ball.x = end.x; ball.y = end.y; }
    }
    return { strokes, holed: false, water, shots };
  }

  /** Plays it like a person who does not know exactly where the city lies. `unsure` is how far off the first guess is, in units. */
  function playLikeAPerson(course: Course, tee: Point, cup: Point, level: Knowledge, unsure: number, random: () => number): number {
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const hands = level === "easy" ? { aim: 0.045, power: 0.09 } : { aim: 0.055, power: 0.11 }, judged = level === "easy" ? 0.7 : 0.45;
    // People see that the ground slopes, but not how much it will turn the ball.
    const inMind = { ...course, pullX: course.pullX.map((v) => v * judged), pullY: course.pullY.map((v) => v * judged) };
    const onLand = (p: Point) => { for (let k = 0; k <= 20; k++) { const t = k / 20, x = p.x + (cup.x - p.x) * t, y = p.y + (cup.y - p.y) * t; if (groundAt(course, x, y) !== WATER) return { x, y }; } return cup; };
    const ball = { x: tee.x, y: tee.y };
    let belief: Point = level === "easy" ? cup : onLand({ x: cup.x + normal() * unsure, y: cup.y + normal() * unsure }), way = wayTo(course, belief);
    for (let strokes = 1; strokes <= MAX_STROKES; strokes++) {
      const shot = plan(inMind, way, ball, belief, hands), aim = turned(shot.dx, shot.dy, normal() * hands.aim);
      const end = roll(course, strike(ball, aim.dx, aim.dy, Math.min(MAX_RANGE, shot.range * (1 + normal() * hands.power))), cup);
      if (end.end === "cup") return strokes;
      if (end.end === "water") strokes++; else { ball.x = end.x; ball.y = end.y; }
      if (level === "easy") continue;
      const dx = cup.x - ball.x, dy = cup.y - ball.y, far = Math.hypot(dx, dy);
      if (level === "medium" || far < SIGHT) belief = cup;
      else { const guess = turned(dx, dy, normal() * 0.17), share = 1 + normal() * 0.05; belief = onLand({ x: ball.x + guess.dx * share, y: ball.y + guess.dy * share }); }
      way = wayTo(course, belief);
    }
    return MAX_STROKES + 1;
  }

  return { wayTo, wayFrom, plan, solve, playLikeAPerson };
}

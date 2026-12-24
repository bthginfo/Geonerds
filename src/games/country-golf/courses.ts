import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { getCountryByCca3 } from "@/data/countries";
import { createSeededRandom, seededShuffle } from "@/lib/random";
import type { Recent } from "@/games/recent";
import { buildCourse, type Course, type CourseFile } from "./physics";
import type { Look } from "./terrain";
import list from "./holes.json";

export const HOLES = 9;

interface Entry { known: number; look: string; holes: string }
const COURSES = list as Record<string, Entry>;

/** One hole of a run: which course, and which of its holes. */
export interface Tee { id: string; cca3: string; index: number; level: number; known: number; look: Look }

export const ALL_TEES: readonly Tee[] = Object.entries(COURSES).flatMap(([cca3, { known, look, holes }]) =>
  [...holes].map((level, index) => ({ id: `${cca3}-${index + 1}`, cca3, index, level: Number(level), known, look: look as Look })));

const allowed: Record<Difficulty, (tee: Tee) => boolean> = {
  easy: (tee) => tee.known <= 2 && tee.level <= 2,
  medium: (tee) => tee.level <= 2,
  hard: (tee) => tee.level >= 2 || tee.known >= 2,
};
/** So that nine holes go around the world. */
const PER_REGION: Record<string, number> = { Europe: 3, Asia: 3, Americas: 3, Africa: 2, Oceania: 1 };

/** Nine holes in nine countries, the best known first. The same seed always gives the same round. */
export function buildRound(difficulty: Difficulty, seed: string, recent?: Recent): Tee[] {
  const seen = new Map((recent?.seen ?? []).map((key, index) => [key, index])), missed = new Set(recent?.missed);
  const pool = seededShuffle(ALL_TEES.filter(allowed[difficulty]), `${seed}:holes`);
  const back = pool.filter((tee) => missed.has(tee.id)).slice(0, 2), rest = pool.filter((tee) => !back.includes(tee));
  // Some old mistakes, then holes never played, then those played longest ago.
  const order = [...back, ...rest.filter((tee) => !seen.has(tee.id)), ...rest.filter((tee) => seen.has(tee.id)).sort((a, b) => seen.get(a.id)! - seen.get(b.id)!)];
  const chosen: Tee[] = [], regions = new Map<string, number>();
  for (const strict of [true, false]) for (const tee of order) {
    if (chosen.length >= HOLES) break;
    const region = getCountryByCca3(tee.cca3)?.region ?? "", count = regions.get(region) ?? 0;
    if (chosen.some((other) => other.cca3 === tee.cca3) || (strict && count >= (PER_REGION[region] ?? 1))) continue;
    chosen.push(tee);
    regions.set(region, count + 1);
  }
  const random = createSeededRandom(`${seed}:order`), rank = new Map(chosen.map((tee) => [tee, tee.level + tee.known * 0.6 + random() * 1.5]));
  return chosen.sort((a, b) => rank.get(a)! - rank.get(b)!);
}

const loaded = new Map<string, Promise<Course>>();

/** Fetches a course once; a failed try can be repeated. Setting it up takes a slow phone several frames, so that part waits for a `quiet` moment. */
export function loadCourse(cca3: string, quiet?: () => Promise<void>): Promise<Course> {
  let course = loaded.get(cca3);
  if (!course) {
    course = fetch(`/golf/${cca3.toLowerCase()}.json`).then((response) => {
      if (!response.ok) throw new Error(`${cca3}: ${response.status}`);
      return response.json() as Promise<CourseFile>;
    }).then(async (file) => { await quiet?.(); return buildCourse(file); });
    loaded.set(cca3, course);
    course.catch(() => loaded.delete(cca3));
  }
  return course;
}

// ── Scoring ───────────────────────────────────────────────────────────

export interface HoleResult { id: string; cca3: string; strokes: number; par: number; holed: boolean; points: number }

export const isGood = (result: Pick<HoleResult, "strokes" | "par" | "holed">) => result.holed && result.strokes <= result.par;

/** At par or better up to 300 points, above par at most 100, times the difficulty. */
export function holePoints(strokes: number, par: number, holed: boolean, difficulty: Difficulty): number {
  if (!holed) return 0;
  const over = strokes - par;
  const base = strokes === 1 || over <= -2 ? 300 : over === -1 ? 260 : over === 0 ? 200 : over === 1 ? 100 : over === 2 ? 60 : 30;
  return Math.round(base * DIFFICULTY_MULTIPLIER[difficulty]);
}

export type Verdict = "ace" | "albatross" | "eagle" | "birdie" | "par" | "bogey" | "double" | "over" | "pickedUp";

export function verdict({ strokes, par, holed }: Pick<HoleResult, "strokes" | "par" | "holed">): Verdict {
  if (!holed) return "pickedUp";
  if (strokes === 1) return "ace";
  const over = strokes - par;
  return over <= -3 ? "albatross" : over === -2 ? "eagle" : over === -1 ? "birdie" : over === 0 ? "par" : over === 1 ? "bogey" : over === 2 ? "double" : "over";
}

const MARKS: Record<Verdict, string> = { ace: "🌟", albatross: "🟢", eagle: "🟢", birdie: "🟢", par: "⚪", bogey: "🟡", double: "🔴", over: "🔴", pickedUp: "⚫" };

/** Header, the card in groups of three, a line in words and the address. */
export function shareText(header: string, results: readonly HoleResult[], total: string): string {
  const marks = results.map((result) => MARKS[verdict(result)]), groups = [0, 3, 6].map((at) => marks.slice(at, at + 3).join("")).filter(Boolean);
  return `${header}\n⛳ ${groups.join(" ")}\n${total}\ngeo-nerds.com`;
}

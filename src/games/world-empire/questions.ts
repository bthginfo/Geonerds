import type { Country, Difficulty } from "@/lib/types";
import { normalize } from "@/lib/fuzzy";
import { createSeededRandom } from "@/lib/random";
import { sample, shuffle } from "@/lib/utils";
import { PLAYABLE, anchorOf, countryOf, landNeighbours } from "./maps";

export type QuestionType = "flag" | "capital" | "outline" | "borders" | "notBorders" | "location";

export interface Question {
  type: QuestionType;
  /** Identifies what is asked; never repeats while fresh questions remain. */
  key: string;
  /** Country the question is about. */
  country: string;
  /** Country codes behind the four answers. */
  options: string[];
  correct: number;
}

/** Capitals that are disputed, split, in flux or a repeat of the country name. */
const AMBIGUOUS_CAPITAL = new Set(["BOL", "ZAF", "NLD", "CIV", "MYS", "LKA", "BEN", "TZA", "ISR", "BDI", "NRU", "TUV", "KIR", "PLW", "MHL", "FSM", "SWZ", "GNQ"]);
/** Flags whose design is currently contested or in transition. */
const NO_FLAG = new Set(["AFG", "SYR"]);
/** Practically identical flags never share a question. */
const FLAG_TWINS = [["TCD", "ROU"], ["IDN", "MCO"], ["NLD", "LUX"], ["IRL", "CIV"]];
/** Pairs that touch only through overseas areas, bridges, tunnels, a contested area or a near-miss of four corners. */
const UNCLEAR_BORDERS = new Set(
  ["FRA-BRA", "FRA-SUR", "FRA-NLD", "ESP-GBR", "ESP-MAR", "IND-AFG", "SRB-ALB", "MAR-MRT", "DNK-CAN", "CYP-GBR", "CYP-TUR", "LKA-IND", "NAM-ZWE", "GBR-FRA", "SGP-MYS", "BHR-SAU", "BWA-ZMB", "SAU-EGY", "ISR-SYR", "ISR-LBN"]
    .flatMap((pair) => { const [a, b] = pair.split("-"); return [pair, `${b}-${a}`]; }),
);
/** Too small for a readable outline. */
const MIN_OUTLINE_AREA = 2_500;

const squash = (value: string) => normalize(value).replace(/\s/g, "");
export function capitalUsable(cca3: string): boolean {
  const c = countryOf(cca3);
  if (!c.capital || AMBIGUOUS_CAPITAL.has(cca3)) return false;
  const capital = squash(c.capital);
  return [c.name.en, c.name.de].every((name) => {
    const n = squash(name);
    return !capital.includes(n) && !n.includes(capital) && capital.slice(0, 4) !== n.slice(0, 4);
  });
}

const unclear = (a: string, b: string) => UNCLEAR_BORDERS.has(`${a}-${b}`);
function clearNeighbours(cca3: string): string[] {
  return landNeighbours(cca3).filter((other) => !unclear(cca3, other));
}
function touches(a: string, b: string): boolean {
  return countryOf(a).borders.includes(b) || countryOf(b).borders.includes(a) || unclear(a, b);
}

/** Flat distance in degrees around `from`; good enough to compare nearby markers. */
export function markerOffset(from: string, to: string): [number, number] {
  const [x0, y0] = anchorOf(from);
  const [x1, y1] = anchorOf(to);
  return [((((x1 - x0) % 360) + 540) % 360 - 180) * Math.max(0.2, Math.cos((y0 * Math.PI) / 180)), y1 - y0];
}
const gap = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Enclaves and city states would sit under a neighbour's marker. */
const markable = (c: Country) => c.area >= 1_000 || (c.borders.length === 0 && c.cca3 !== "SGP");

const NEAREST = new Map<string, { country: Country; at: [number, number] }[]>();
/** Every other country, closest marker first. */
function nearest(cca3: string) {
  let list = NEAREST.get(cca3);
  if (!list) {
    list = PLAYABLE.filter((c) => c.cca3 !== cca3)
      .map((country) => ({ country, at: markerOffset(cca3, country.cca3) }))
      .sort((a, b) => gap(a.at, [0, 0]) - gap(b.at, [0, 0]));
    NEAREST.set(cca3, list);
  }
  return list;
}

/** Markers must stay apart by this share of the inset's radius. */
export const MARKER_GAP = 0.36;

function locationOptions(cca3: string, difficulty: Difficulty, random: () => number, asked: ReadonlySet<string>): string[] | null {
  const near = nearest(cca3).filter(({ country }) => markable(country)).slice(0, 16)
    .map(({ country, at }) => ({ code: country.cca3, tier: country.difficulty, at }));
  const maxTier = difficulty === "easy" ? 2 : difficulty === "medium" ? 3 : 4;
  const answers = shuffle(near.filter((c) => c.tier <= maxTier && !asked.has(`location:${cca3}:${c.code}`)), random);
  for (const answer of answers) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const picked = [answer];
      for (const c of shuffle(near, random)) {
        if (picked.length === 4) break;
        if (c.code !== answer.code) picked.push(c);
      }
      const radius = Math.max(...picked.map((c) => gap(c.at, [0, 0])));
      const apart = picked.every((a, i) => gap(a.at, [0, 0]) >= MARKER_GAP * 0.7 * radius && picked.every((b, j) => i === j || gap(a.at, b.at) >= MARKER_GAP * radius));
      if (picked.length === 4 && apart) return picked.map((c) => c.code);
    }
  }
  return null;
}

/** Three wrong answers: far away on easy, same continent on medium, close by on hard. */
function distractors(cca3: string, difficulty: Difficulty, random: () => number, allowed: (code: string) => boolean): string[] {
  const own = countryOf(cca3);
  const pool = PLAYABLE.filter((c) => c.cca3 !== cca3 && allowed(c.cca3));
  const byDistance = () => nearest(cca3).map(({ country }) => country).filter((c) => allowed(c.cca3));
  let preferred: Country[];
  if (difficulty === "easy") preferred = pool.filter((c) => c.region !== own.region && c.difficulty <= 2);
  else if (difficulty === "medium") preferred = pool.filter((c) => c.region === own.region);
  else preferred = byDistance().slice(0, 9);
  if (preferred.length < 3) preferred = byDistance().slice(0, 12);
  return sample(preferred, 3, random).map((c) => c.cca3);
}

export function questionTypes(cca3: string, difficulty: Difficulty): QuestionType[] {
  const c = countryOf(cca3);
  const types: QuestionType[] = ["location"];
  if (!NO_FLAG.has(cca3)) types.push("flag");
  if (capitalUsable(cca3)) types.push("capital");
  if (c.area >= MIN_OUTLINE_AREA) types.push("outline");
  const neighbours = clearNeighbours(cca3).length;
  if (neighbours > 0) types.push("borders");
  if (neighbours > 2 && difficulty !== "easy") types.push("notBorders");
  return types;
}

function finish(type: QuestionType, cca3: string, answer: string, wrong: string[], random: () => number, key: string): Question {
  const options = shuffle([answer, ...wrong], random);
  return { type, key, country: cca3, options, correct: options.indexOf(answer) };
}

export function buildQuestion(type: QuestionType, cca3: string, difficulty: Difficulty, random: () => number, asked: ReadonlySet<string>): Question | null {
  const fresh = (codes: string[]) => { const open = codes.filter((code) => !asked.has(`${type}:${cca3}:${code}`)); return shuffle(open.length ? open : codes, random); };
  switch (type) {
    case "flag":
    case "capital":
    case "outline": {
      const twins = FLAG_TWINS.filter((pair) => pair.includes(cca3)).flat();
      const allowed = (code: string) =>
        type === "flag" ? !NO_FLAG.has(code) && !twins.includes(code) : type === "capital" ? capitalUsable(code) : countryOf(code).area >= MIN_OUTLINE_AREA;
      return finish(type, cca3, cca3, distractors(cca3, difficulty, random, allowed), random, `${type}:${cca3}`);
    }
    case "borders": {
      const [answer] = fresh(clearNeighbours(cca3));
      if (!answer) return null;
      return finish(type, cca3, answer, distractors(cca3, difficulty, random, (code) => !touches(cca3, code)), random, `${type}:${cca3}:${answer}`);
    }
    case "notBorders": {
      const neighbours = clearNeighbours(cca3);
      if (neighbours.length < 3) return null;
      const [answer] = distractors(cca3, difficulty, random, (code) => !touches(cca3, code) && !asked.has(`${type}:${cca3}:${code}`));
      if (!answer) return null;
      return finish(type, cca3, answer, sample(neighbours, 3, random), random, `${type}:${cca3}:${answer}`);
    }
    case "location": {
      const picked = locationOptions(cca3, difficulty, random, asked) ?? locationOptions(cca3, "hard", random, new Set());
      if (!picked) return null;
      return finish(type, cca3, picked[0], picked.slice(1), random, `${type}:${cca3}:${picked[0]}`);
    }
  }
}

/** `count` questions about one country: fresh ones first, then as varied as possible. Deterministic per seed. */
export function planQuestions(cca3: string, count: number, difficulty: Difficulty, seed: string, asked: ReadonlySet<string>): Question[] {
  const random = createSeededRandom(`empire-questions:${seed}:${cca3}`);
  const known = new Set(asked);
  const order = shuffle(questionTypes(cca3, difficulty), random);
  const plan: Question[] = [];
  const used = new Map<QuestionType, number>();
  while (plan.length < count) {
    // Least used topic first; a topic with nothing fresh left is only the fallback.
    const byUse = [...order].sort((a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0));
    let chosen: Question | null = null;
    for (const type of byUse) {
      const question = buildQuestion(type, cca3, difficulty, random, known);
      if (!question) continue;
      if (!known.has(question.key)) { chosen = question; break; }
      chosen ??= question;
    }
    if (!chosen) throw new Error(`No question for ${cca3}`);
    plan.push(chosen);
    known.add(chosen.key);
    used.set(chosen.type, (used.get(chosen.type) ?? 0) + 1);
  }
  return plan;
}

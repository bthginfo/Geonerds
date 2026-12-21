import type { Country } from "@/lib/types";
import { COUNTRIES, getCountryByCca3 } from "@/data/countries";
import { createSeededRandom } from "@/lib/random";
import { normalize } from "@/lib/fuzzy";

/**
 * Pure rules of Speed Duel, shared by the browser (GeoBot and recorded runs)
 * and the server (live matches). Bump ENGINE_VERSION whenever questions for a
 * given seed change: recorded runs of another version are never replayed.
 */
export const ENGINE_VERSION = 1;
export const DUEL_LENGTH = 15;
export const ANSWER_MS = 10_000;
/** Faster than this is not a human reading a question; such times are raised to it. */
export const MIN_ANSWER_MS = 350;
/** Pause between two questions in which both answers are shown. */
export const REVEAL_MS = 2_400;
/** "You vs …" plus countdown before the first question. */
export const INTRO_MS = 3_600;
/** Rope position (in pull units) at which a team is over the line. */
export const WIN_AT = 48;
/** Shortest recorded run worth replaying. */
export const MIN_GHOST_LENGTH = 10;

export type DuelKind = "flag" | "capital" | "outline" | "map";
export type Side = "a" | "b";
export type Winner = Side | "draw";
export type BotStrength = "easy" | "medium" | "hard";
/** [chosen option 0–3 or -1 for no answer, time in ms]. */
export type DuelAnswer = [choice: number, ms: number];

/** Ready-to-draw content of a live question, without naming the country. */
export interface DuelPrompt {
  flag?: string;
  capital?: { en: string; de: string };
  outline?: string;
  map?: { grid: string; target: string; rest: string };
}

export interface DuelQuestion {
  kind: DuelKind;
  /** Empty while a live question is still open for this player. */
  answer: string;
  /** Four country codes; the order is the same for both players. */
  options: string[];
  /** -1 while unknown. */
  correct: number;
  prompt?: DuelPrompt;
}

// ── Questions ─────────────────────────────────────────────────────────

/** Never asked at all: contested statehood or capital makes "one right answer" a political claim. */
const EXCLUDED = new Set(["PSE", "TWN", "UNK", "ISR", "AFG"]);
/** Drawn borders are contested, so no outline or map questions. */
const CONTESTED_BORDERS = new Set(["RUS", "UKR", "CHN", "IND", "PAK", "MAR", "SRB", "CYP", "GEO", "ARM", "AZE", "MDA", "SOM", "SDN", "SSD", "SYR", "EGY", "VEN", "GUY", "ERI", "ETH", "DZA", "MRT", "KGZ", "TJK"]);
const AMBIGUOUS_CAPITAL = new Set(["BOL", "ZAF", "NLD", "CIV", "MYS", "LKA", "BEN", "TZA", "BDI", "NRU", "TUV", "KIR", "PLW", "MHL", "FSM", "SWZ", "IDN", "GNQ"]);
/** Flags too alike to tell apart in a hurry; they never share a question. */
const LOOKALIKES = [["TCD", "ROU", "MDA", "AND"], ["IDN", "MCO", "POL"], ["NLD", "LUX"], ["AUS", "NZL"], ["IRL", "CIV"], ["MLI", "SEN", "GIN"], ["VEN", "COL", "ECU"], ["SVN", "SVK", "RUS"], ["NOR", "ISL"], ["HND", "SLV", "NIC", "GTM"], ["QAT", "BHR"]];

const squash = (value: string) => normalize(value).replace(/\s/g, "");
/** Capitals that repeat the country name would give the answer away. */
function capitalAskable(c: Country): boolean {
  if (!c.capital || AMBIGUOUS_CAPITAL.has(c.cca3)) return false;
  const capital = squash(c.capital);
  return [c.name.en, c.name.de].every((name) => {
    const n = squash(name);
    return !capital.includes(n) && !n.includes(capital) && capital.slice(0, 4) !== n.slice(0, 4);
  });
}

const POOL = COUNTRIES.filter((c) => c.independent && c.unMember && !EXCLUDED.has(c.cca3));
const askable: Record<DuelKind, (c: Country) => boolean> = {
  flag: () => true,
  capital: capitalAskable,
  outline: (c) => c.area >= 25_000 && !CONTESTED_BORDERS.has(c.cca3),
  map: (c) => c.area >= 75_000 && !CONTESTED_BORDERS.has(c.cca3),
};
const ASKABLE = Object.fromEntries((Object.keys(askable) as DuelKind[]).map((kind) => [kind, POOL.filter(askable[kind])])) as Record<DuelKind, Country[]>;
const alike = (a: string, b: string) => LOOKALIKES.some((group) => group.includes(a) && group.includes(b));

function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.floor(random() * list.length)];
}
function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function buildDuel(seed: string): DuelQuestion[] {
  const random = createSeededRandom(`speed-duel:v${ENGINE_VERSION}:${seed}`);
  const kinds = shuffled<DuelKind>(["flag", "flag", "flag", "flag", "flag", "capital", "capital", "capital", "capital", "outline", "outline", "outline", "map", "map", "map"], random);
  const used = new Set<string>();
  return kinds.map((kind, index) => {
    const tier = index < 5 ? 1 : index < 10 ? 2 : 3;
    const answer = pick(ASKABLE[kind].filter((c) => c.difficulty <= tier && !used.has(c.cca3)), random);
    used.add(answer.cca3);
    const options = [answer.cca3];
    const fits = (c: Country) => c.cca3 !== answer.cca3 && !options.includes(c.cca3) && c.difficulty <= tier + 1 && !(kind === "flag" && options.some((o) => alike(o, c.cca3)));
    // One near neighbour, the rest from the same part of the world, so guessing by region does not help.
    for (const near of [(c: Country) => c.subregion === answer.subregion, (c: Country) => c.region === answer.region, (c: Country) => c.region === answer.region]) {
      const local = POOL.filter((c) => fits(c) && near(c));
      options.push(pick(local.length ? local : POOL.filter(fits), random).cca3);
    }
    const order = shuffled(options, random);
    return { kind, answer: answer.cca3, options: order, correct: order.indexOf(answer.cca3) };
  });
}

export function questionCountry(code: string): Country {
  const country = getCountryByCca3(code);
  if (!country) throw new Error(`Unknown country ${code}`);
  return country;
}

// ── Rope ──────────────────────────────────────────────────────────────

/** Correct answers pull 8 (last moment) to 18 (instant); wrong ones slip; no answer holds still. */
export function pullOf(question: DuelQuestion, [choice, ms]: DuelAnswer): number {
  if (choice < 0) return 0;
  if (choice !== question.correct) return -5;
  return 8 + 10 * (1 - Math.min(ANSWER_MS, Math.max(0, ms)) / ANSWER_MS);
}

export interface DuelResult {
  /** Rope position after each settled question; positive = side a ahead. */
  positions: number[];
  position: number;
  winner: Winner | null;
}

/** Replays the rope from both answer lists; the one place that decides a winner. */
export function evaluate(questions: readonly DuelQuestion[], a: readonly DuelAnswer[], b: readonly DuelAnswer[], length = DUEL_LENGTH): DuelResult {
  const positions: number[] = [];
  let position = 0;
  const total = Math.min(length, questions.length);
  for (let i = 0; i < Math.min(a.length, b.length, total); i++) {
    position = Math.min(WIN_AT, Math.max(-WIN_AT, position + pullOf(questions[i], a[i]) - pullOf(questions[i], b[i])));
    positions.push(position);
    if (Math.abs(position) >= WIN_AT) return { positions, position, winner: position > 0 ? "a" : "b" };
  }
  const over = positions.length === total;
  return { positions, position, winner: !over ? null : Math.abs(position) < 0.5 ? "draw" : position > 0 ? "a" : "b" };
}

// ── Match clock ───────────────────────────────────────────────────────

export interface MatchCore {
  a: DuelAnswer[];
  b: DuelAnswer[];
  /** Current question and the moment it opens. */
  q: number;
  qAt: number;
  winner: Winner | null;
  length: number;
}

export function newMatch(now: number, length = DUEL_LENGTH): MatchCore {
  return { a: [], b: [], q: 0, qAt: now + INTRO_MS, winner: null, length };
}

/** Moves the match on once both sides have answered or the time (plus grace) is up. */
export function settle(match: MatchCore, questions: readonly DuelQuestion[], now: number, graceMs = 0): MatchCore {
  if (match.winner) return match;
  const { q } = match;
  if (now >= match.qAt + ANSWER_MS + graceMs) {
    const miss: DuelAnswer = [-1, ANSWER_MS];
    if (match.a.length === q) match = { ...match, a: [...match.a, miss] };
    if (match.b.length === q) match = { ...match, b: [...match.b, miss] };
  }
  if (match.a.length <= q || match.b.length <= q) return match;
  const { winner } = evaluate(questions, match.a, match.b, match.length);
  return winner ? { ...match, winner } : { ...match, q: q + 1, qAt: now + REVEAL_MS };
}

export type SubmitError = "wrong_question" | "already_answered" | "too_early" | "invalid_answer" | "over";

/** Latency we allow for between the click and its arrival at the server. */
const LATENCY_MS = 1_500;
const CLOCK_SLACK_MS = 300;

/**
 * Adds one answer. The player's own stopwatch counts (so a slow line costs
 * nothing), but only within what the match clock allows.
 */
export function submit(match: MatchCore, side: Side, q: number, choice: number, ms: number, now: number): { match: MatchCore } | { error: SubmitError } {
  if (match.winner) return { error: "over" };
  if (!Number.isInteger(choice) || choice < 0 || choice > 3 || !Number.isFinite(ms) || ms < 0) return { error: "invalid_answer" };
  if (q !== match.q) return { error: q < match.q ? "already_answered" : "wrong_question" };
  if (match[side].length > q) return { error: "already_answered" };
  const elapsed = now - match.qAt;
  if (elapsed < -CLOCK_SLACK_MS) return { error: "too_early" };
  const time = Math.round(Math.min(ANSWER_MS, Math.max(MIN_ANSWER_MS, elapsed - LATENCY_MS, ms)));
  return { match: { ...match, [side]: [...match[side], [choice, time]] } };
}

// ── GeoBot ────────────────────────────────────────────────────────────

const BOT: Record<BotStrength, { hit: number; ms: number }> = {
  easy: { hit: 0.55, ms: 6000 },
  medium: { hit: 0.72, ms: 4300 },
  hard: { hit: 0.88, ms: 2700 },
};

export function botAnswers(seed: string, strength: BotStrength): DuelAnswer[] {
  const random = createSeededRandom(`speed-duel:bot:${strength}:${seed}`);
  const { hit, ms } = BOT[strength];
  return buildDuel(seed).map((question, index) => {
    const right = random() < hit - (index >= 10 ? 0.08 : 0);
    const time = Math.round(Math.min(9400, Math.max(1100, ms * (0.6 + random() * 0.55 + random() * 0.35))));
    return [right ? question.correct : (question.correct + 1 + Math.floor(random() * 3)) % 4, time];
  });
}

// ── Points ────────────────────────────────────────────────────────────

export type RivalKind = "live" | "ghost" | BotStrength;
const WIN_BONUS: Record<RivalKind, number> = { live: 500, ghost: 400, easy: 150, medium: 300, hard: 450 };

export function answerPoints(question: DuelQuestion, [choice, ms]: DuelAnswer): number {
  return choice === question.correct ? 100 + Math.round(50 * (1 - Math.min(ANSWER_MS, ms) / ANSWER_MS)) : 0;
}

export function bonusPoints(outcome: "win" | "draw" | "loss", rival: RivalKind): number {
  return outcome === "win" ? WIN_BONUS[rival] : outcome === "draw" ? WIN_BONUS[rival] / 2 : 0;
}

// ── Recorded runs ─────────────────────────────────────────────────────

/** Checks a run reported after playing against GeoBot or a recording. Null = not plausible. */
export function plausibleRun(seed: string, value: unknown, elapsedMs: number): DuelAnswer[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > DUEL_LENGTH) return null;
  const answers: DuelAnswer[] = [];
  for (const entry of value) {
    if (!Array.isArray(entry) || entry.length !== 2) return null;
    const [choice, ms] = entry as [unknown, unknown];
    if (typeof choice !== "number" || typeof ms !== "number" || !Number.isInteger(choice) || !Number.isInteger(ms)) return null;
    if (choice < -1 || choice > 3 || ms > ANSWER_MS || (choice >= 0 ? ms < MIN_ANSWER_MS : ms !== ANSWER_MS)) return null;
    answers.push([choice, ms]);
  }
  // The questions and pauses alone take this long; a script that skips them is caught here.
  const least = INTRO_MS + answers.reduce((sum, [, ms]) => sum + ms, 0) + (answers.length - 1) * REVEAL_MS;
  if (elapsedMs < least - 1500) return null;
  const questions = buildDuel(seed);
  const right = answers.filter(([choice], i) => choice === questions[i].correct);
  const average = right.reduce((sum, [, ms]) => sum + ms, 0) / Math.max(1, right.length);
  return right.length >= 5 && average < 700 ? null : answers;
}

/** Only complete, engaged runs become recordings for others. */
export function worthRecording(seed: string, answers: readonly DuelAnswer[]): boolean {
  const questions = buildDuel(seed);
  return answers.length >= MIN_GHOST_LENGTH && answers.filter(([choice], i) => choice === questions[i].correct).length >= 4;
}

export const ROOM_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const ROOM_LENGTH = 5;
export function normalizeRoom(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return code.length === ROOM_LENGTH && [...code].every((char) => ROOM_ALPHABET.includes(char)) ? code : null;
}

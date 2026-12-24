import type { Country } from "@/lib/types";
import { sample, shuffle } from "@/lib/utils";

/**
 * What a player was asked lately in one game. New runs start with questions
 * they have not seen for a while, and bring back some they got wrong. Duels
 * never use this: both sides must get the same questions.
 */
export interface Recent { seen: string[]; missed: string[] }

const KEY = "geonerds-recent";
const MAX_SEEN = 80;
const MAX_MISSED = 40;
/** At most this share of a run repeats old mistakes. */
const MISSED_SHARE = 0.2;

type Store = Record<string, Recent>;

function readStore(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Store : {};
  } catch { return {}; }
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);

export function readRecent(gameId: string): Recent {
  const entry = readStore()[gameId];
  return { seen: strings(entry?.seen), missed: strings(entry?.missed) };
}

/** Newest questions last; a right answer takes a question off the list of mistakes. */
export function updateRecent(recent: Recent, answers: readonly { key: string; good: boolean }[]): Recent {
  const keys = new Set(answers.map((answer) => answer.key));
  const good = new Set(answers.filter((answer) => answer.good).map((answer) => answer.key));
  const missed = answers.filter((answer) => !answer.good).map((answer) => answer.key);
  return {
    seen: [...recent.seen.filter((key) => !keys.has(key)), ...keys].slice(-MAX_SEEN),
    missed: [...recent.missed.filter((key) => !keys.has(key)), ...missed].filter((key) => !good.has(key)).slice(-MAX_MISSED),
  };
}

export function rememberAnswers(gameId: string, answers: readonly { key: string; good: boolean }[]) {
  if (!answers.length) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readStore(), [gameId]: updateRecent(readRecent(gameId), answers) }));
  } catch { /* Private mode: every run is simply random. */ }
}

/** `count` different entries: some old mistakes, then unseen ones, then those seen longest ago. */
export function pickFresh<T>(pool: readonly T[], keyOf: (item: T) => string, count: number, random: () => number, recent?: Recent): T[] {
  const wanted = Math.min(count, pool.length);
  if (!recent || (!recent.seen.length && !recent.missed.length)) return sample(pool, wanted, random);
  const missed = new Set(recent.missed), age = new Map(recent.seen.map((key, index) => [key, index]));
  const back = sample(pool.filter((item) => missed.has(keyOf(item))), Math.floor(wanted * MISSED_SHARE), random);
  const taken = new Set(back.map(keyOf));
  const rest = pool.filter((item) => !taken.has(keyOf(item)));
  const fresh = sample(rest.filter((item) => !age.has(keyOf(item))), wanted - back.length, random);
  const oldest = rest.filter((item) => age.has(keyOf(item))).sort((a, b) => age.get(keyOf(a))! - age.get(keyOf(b))!).slice(0, Math.max(0, wanted - back.length - fresh.length));
  return shuffle([...back, ...fresh, ...oldest], random);
}

export const countryKey = (country: Country) => country.cca3;

import { defensibleLanguages, languageLabel, officialLanguages } from "@/lib/languages";
import type { Country, Difficulty, Locale } from "@/lib/types";

export type ConnectionRelation = "border" | "language" | "currency" | "subregion";

export interface ConnectionStep {
  anchor: Country;
  answer: Country;
  relation: ConnectionRelation;
  candidates: Country[];
  evidence: string;
}

export interface ConnectionPuzzle {
  start: Country;
  steps: ConnectionStep[];
}

export type RandomSource = () => number;

function shuffled<T>(values: readonly T[], rng: RandomSource): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function sharedValue(a: string[], b: string[]): string | null {
  return a.find((value) => b.includes(value)) ?? null;
}

export function relationEvidence(a: Country, b: Country, relation: ConnectionRelation): string | null {
  if (relation === "border") return a.borders.includes(b.cca3) || b.borders.includes(a.cca3) ? "border" : null;
  if (relation === "language") return sharedValue(officialLanguages(a), officialLanguages(b));
  if (relation === "currency") return sharedValue(a.currencies, b.currencies);
  return a.subregion && a.subregion === b.subregion ? a.subregion : null;
}

/** Every currency shared by at least two countries in the atlas data. */
const CURRENCY_DE: Record<string, string> = {
  Euro: "Euro", "Eastern Caribbean dollar": "Ostkaribischer Dollar", "Australian dollar": "Australischer Dollar",
  "United States dollar": "US-Dollar", "West African CFA franc": "CFA-Franc (Westafrika)", "Central African CFA franc": "CFA-Franc (Zentralafrika)",
  "Indian rupee": "Indische Rupie", "Botswana pula": "Botswanischer Pula", "Singapore dollar": "Singapur-Dollar",
  "Chinese yuan": "Chinesischer Yuan", "Egyptian pound": "Ägyptisches Pfund", "South African rand": "Südafrikanischer Rand",
  "Israeli new shekel": "Israelischer Neuer Schekel", "Japanese yen": "Japanischer Yen", "Jordanian dinar": "Jordanischer Dinar",
  "Swiss franc": "Schweizer Franken", "British pound": "Britisches Pfund",
};

/** The shared language or currency in the player's language. */
export function evidenceLabel(relation: ConnectionRelation, evidence: string, locale: Locale): string {
  if (relation === "language") return languageLabel(evidence, locale);
  return relation === "currency" && locale === "de" ? CURRENCY_DE[evidence] ?? evidence : evidence;
}

export function matchesRelation(a: Country, b: Country, relation: ConnectionRelation): boolean {
  return a.cca3 !== b.cca3 && relationEvidence(a, b, relation) !== null;
}

/** A wrong option must be clearly wrong: Austria is no trap for "shares a language with Germany". */
export function isClearMismatch(a: Country, b: Country, relation: ConnectionRelation): boolean {
  if (matchesRelation(a, b, relation)) return false;
  return relation !== "language" || !sharedValue([...defensibleLanguages(a)], [...defensibleLanguages(b)]);
}

const SETTINGS: Record<Difficulty, { length: number; candidates: number; relations: ConnectionRelation[] }> = {
  easy: { length: 4, candidates: 3, relations: ["border", "subregion"] },
  medium: { length: 5, candidates: 4, relations: ["border", "subregion", "language"] },
  hard: { length: 6, candidates: 5, relations: ["border", "subregion", "language", "currency"] },
};

export function connectionSettings(difficulty: Difficulty) {
  return SETTINGS[difficulty];
}

export function buildConnectionPuzzle(
  countries: readonly Country[],
  difficulty: Difficulty,
  rng: RandomSource = Math.random
): ConnectionPuzzle | null {
  const settings = SETTINGS[difficulty];
  const playable = countries.filter((country) => country.independent && country.name.en && country.subregion);

  function buildFrom(anchor: Country, remaining: number, used: Set<string>): ConnectionStep[] | null {
    if (remaining === 0) return [];
    for (const relation of shuffled(settings.relations, rng)) {
      const answers = shuffled(
        playable.filter((candidate) => !used.has(candidate.cca3) && matchesRelation(anchor, candidate, relation)),
        rng
      ).slice(0, 24);

      for (const answer of answers) {
        const distractors = playable.filter(
          (candidate) =>
            candidate.cca3 !== answer.cca3 &&
            !used.has(candidate.cca3) &&
            isClearMismatch(anchor, candidate, relation)
        );
        if (distractors.length < settings.candidates - 1) continue;
        const nextUsed = new Set(used).add(answer.cca3);
        const tail = buildFrom(answer, remaining - 1, nextUsed);
        if (!tail) continue;
        const evidence = relationEvidence(anchor, answer, relation);
        if (!evidence) continue;
        const candidates = shuffled(
          [answer, ...shuffled(distractors, rng).slice(0, settings.candidates - 1)],
          rng
        );
        return [{ anchor, answer, relation, candidates, evidence }, ...tail];
      }
    }
    return null;
  }

  for (const start of shuffled(playable, rng).slice(0, 60)) {
    const steps = buildFrom(start, settings.length, new Set([start.cca3]));
    if (steps) return { start, steps };
  }
  return null;
}

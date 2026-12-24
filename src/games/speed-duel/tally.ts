import type { ReviewItem } from "@/components/game/review";
import { countryName } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { newRunSeed } from "@/lib/random";
import type { Locale } from "@/lib/types";
import { answerPoints, bonusPoints, buildDuel, questionCountry, type DuelAnswer, type DuelKind, type DuelQuestion } from "./engine";
import type { Duel } from "./use-duel";

export interface Tally { score: number; correct: number; total: number; bestStreak: number; hits: string[]; bonus: number; points: number }

export const playedOf = (duel: Pick<Duel, "mine" | "theirs">) => Math.min(duel.mine.length, duel.theirs.length);

/** What a finished duel is worth. Everything is derived from the two answer lists. */
export function tally(duel: Pick<Duel, "mine" | "theirs" | "questions" | "outcome" | "rivalLeft" | "rivalKind">): Tally {
  const played = playedOf(duel);
  let points = 0, correct = 0, streak = 0, bestStreak = 0;
  const hits: string[] = [];
  for (let i = 0; i < played; i++) {
    const question = duel.questions[i], ok = duel.mine[i][0] === question.correct;
    points += answerPoints(question, duel.mine[i]);
    if (ok) { correct++; hits.push(question.answer); }
    streak = ok ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  const bonus = duel.outcome && !(duel.rivalLeft && played < 5) ? bonusPoints(duel.outcome, duel.rivalKind) : 0;
  return { points, bonus, score: points + bonus, correct, total: played, bestStreak, hits };
}

/** Seconds with one decimal, as spoken on a stopwatch. */
export const seconds = (ms: number, locale: Locale) => new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);

/** Names a question for the list of answers, for practice and for telling repeats. */
export const questionKey = (question: Pick<DuelQuestion, "kind" | "answer">) => `${question.kind}:${question.answer}`;

const ASKED: Record<DuelKind, { de: string; en: string }> = {
  flag: { de: "Flagge", en: "Flag" }, capital: { de: "Hauptstadt", en: "Capital" }, outline: { de: "Umriss", en: "Outline" }, map: { de: "Lage auf dem Globus", en: "Place on the globe" },
};

/** One line of the list of answers. In a duel the time counts, so it is named with a right answer. */
export function reviewItem(question: DuelQuestion, [choice, ms]: DuelAnswer, locale: Locale, timed = true): ReviewItem {
  const de = locale === "de", country = questionCountry(question.answer), good = choice === question.correct;
  const what = `${ASKED[question.kind][locale]}${question.kind === "capital" ? ` ${capitalLabel(country, locale)}` : ""}`;
  return {
    key: questionKey(question), good, answer: countryName(country, locale), flag: country.flag,
    subject: good && timed ? `${what}, ${seconds(ms, locale)} ${de ? "Sekunden" : "seconds"}` : what,
    picked: good ? undefined : choice < 0 ? (de ? "keine" : "none") : countryName(questionCountry(question.options[choice]), locale),
  };
}

export const reviewOf = (duel: Pick<Duel, "mine" | "theirs" | "questions">, locale: Locale): ReviewItem[] =>
  duel.questions.slice(0, playedOf(duel)).flatMap((question, i) => (question.answer ? [reviewItem(question, duel.mine[i], locale)] : []));

/** Questions of this visit. Mistakes are practised with the same four countries to choose from. */
const asked = new Map<string, DuelQuestion>();
export function keepQuestions(questions: readonly DuelQuestion[]) {
  for (const question of questions) if (question.answer) asked.set(questionKey(question), { ...question, prompt: undefined });
}
export function practiceDeck(only: ReadonlySet<string>, shuffle: <T>(list: readonly T[]) => T[]): DuelQuestion[] {
  return [...only].map((key) => asked.get(key)).filter((question): question is DuelQuestion => !!question).map((question) => {
    const options = shuffle(question.options);
    return { ...question, options, correct: options.indexOf(question.answer) };
  });
}

/** Of a few deals, the one that repeats the fewest questions the player has just seen. */
export function freshSeed(seen: Iterable<string>, deal: () => string = newRunSeed, tries = 12): string {
  const known = new Set(seen);
  let best = deal(), least = Infinity;
  for (let i = 0, seed = best; i < tries && least > 0; i++, seed = deal()) {
    const repeats = buildDuel(seed).filter((question) => known.has(questionKey(question))).length;
    if (repeats < least) { least = repeats; best = seed; }
  }
  return best;
}

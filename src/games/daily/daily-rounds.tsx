import type { Country, Difficulty, Locale } from "@/lib/types";
import { CountrySign } from "@/components/game/country-sign";
import { FitFlag } from "@/components/flag-image";
import { poolForDifficulty, withCapital, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel, capitalAccepted, countryAccepted } from "@/games/aliases";
import { currencyLabel, simplifyCurrency } from "@/lib/currency";
import { canonicalLanguage, defensibleLanguages, languageLabel, officialLanguages } from "@/lib/languages";
import { crossesEquator, hasDisputedNeighbourCount, landNeighbourCount, secondRegion, withoutFlagTwin } from "@/games/round-utils";
import { FACT_QUESTIONS } from "@/lib/fact-questions";
import { DAILY_COUNT, WEEKLY_COUNT, mulberry32, seedFromKey, sampleWith, shuffleWith } from "@/lib/daily";
import type { QuizOption, QuizRound } from "@/games/quiz-core";

type Builder = (answer: Country, pool: Country[], rng: () => number, locale: Locale, maxFactTier: 1 | 2 | 3) => QuizRound | null;

export function uniqueExtreme<T>(items: readonly T[], value: (item: T) => number, direction: "min" | "max"): T | null {
  if (items.length < 4) return null;
  const sorted = [...items].sort((a, b) => direction === "min" ? value(a) - value(b) : value(b) - value(a));
  return value(sorted[0]) === value(sorted[1]) ? null : sorted[0];
}

export function borderCountOptions(real: number, rng: () => number): number[] | null {
  if (!Number.isInteger(real) || real < 0) return null;
  const candidates = shuffleWith(
    Array.from({ length: 15 }, (_, index) => index).filter((value) => value !== real),
    rng
  );
  const distractors = candidates.slice(0, 3);
  return distractors.length === 3 ? shuffleWith([real, ...distractors], rng) : null;
}

export function maxFactTierForDifficulty(difficulty: Difficulty): 1 | 2 | 3 {
  return difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : 3;
}

export function eligibleFactQuestions(pool: readonly Country[], maxTier: 1 | 2 | 3) {
  const poolSet = new Set(pool.map((country) => country.cca3));
  return FACT_QUESTIONS.filter((question) => question.tier <= maxTier && poolSet.has(question.cca3) && getCountryByCca3(question.cca3));
}

function opts(items: QuizOption[], rng: () => number) {
  return shuffleWith(items, rng);
}

function qt(locale: Locale, en: string, de: string) {
  return locale === "de" ? de : en;
}

const REGIONS = ["Africa", "Americas", "Asia", "Europe", "Oceania"];
const REGION_DE: Record<string, string> = {
  Africa: "Afrika",
  Americas: "Amerika",
  Asia: "Asien",
  Europe: "Europa",
  Oceania: "Ozeanien",
};
function regionLabel(r: string, locale: Locale) {
  return locale === "de" ? REGION_DE[r] ?? r : r;
}

/** A question about one country: its flag and name are the picture. The topic names it in the list of answers. */
const about = (a: Country, locale: Locale, en: string, de: string, topic: { en: string; de: string }): Pick<QuizRound, "question" | "prompt" | "picture" | "subject"> => ({
  question: qt(locale, en, de),
  prompt: <CountrySign name={countryName(a, locale)} flag={a.flag} />,
  picture: true,
  subject: `${countryName(a, locale)}: ${qt(locale, topic.en, topic.de)}`,
});

/** A question that stands alone: the answers, with their flags, are all there is to look at. */
const alone = (text: string): Pick<QuizRound, "prompt" | "subject"> => ({
  prompt: <h2 className="max-w-[17ch] text-balance text-center font-display text-[2rem] font-bold leading-[1.1] lg:text-5xl">{text}</h2>,
  subject: text,
});

/** Countries as answers. Their flags show from the start unless they would give something away. */
const countryOptions = (countries: Country[], locale: Locale, flagFirst = true) => countries.map((country) => ({ id: country.cca3, label: countryName(country, locale), flag: country.flag, flagFirst }));

const builders: Builder[] = [
  // Flag → country
  (a, pool, rng, locale) => {
    const distract = sampleWith(pool.filter((c) => c.cca3 !== a.cca3), 3, rng);
    return {
      key: `flag-${a.cca3}`,
      question: qt(locale, "Which country's flag is this?", "Welches Land hat diese Flagge?"),
      prompt: <FitFlag code={a.flag} alt={qt(locale, "Flag", "Flagge")} />,
      picture: true,
      options: opts(countryOptions(withoutFlagTwin(a, [a, ...distract], pool), locale, false), rng),
      correctId: a.cca3,
      accepted: countryAccepted(a),
      answerLabel: countryName(a, locale),
      factCountry: a,
    };
  },
  // Country → capital
  (a, pool, rng, locale) => {
    const withCap = pool.filter((c) => c.capital);
    if (!a.capital || withCap.length < 4) return null;
    const distract = sampleWith(withCap.filter((c) => c.cca3 !== a.cca3), 3, rng);
    return {
      key: `cap-${a.cca3}`,
      ...about(a, locale, "What is the capital?", "Wie heißt die Hauptstadt?", { en: "capital", de: "Hauptstadt" }),
      options: opts([a, ...distract].map((c) => ({ id: c.cca3, label: capitalLabel(c, locale), flag: c.flag })), rng),
      correctId: a.cca3,
      accepted: capitalAccepted(a),
      answerLabel: capitalLabel(a, locale),
      factCountry: a,
    };
  },
  // Currency (base unit) → country
  (a, pool, rng, locale) => {
    if (!a.currencies.length) return null;
    const correct = simplifyCurrency(a.currencies[0]);
    const distract = Array.from(
      new Set(
        pool
          .filter((c) => c.cca3 !== a.cca3 && c.currencies.length)
          .map((c) => simplifyCurrency(c.currencies[0]))
          .filter((u) => u !== correct)
      )
    );
    if (distract.length < 3) return null;
    const labels = opts(
      [{ id: "c", label: currencyLabel(a.currencies[0], locale) }, ...sampleWith(distract, 3, rng).map((u, i) => ({ id: `d${i}`, label: currencyLabel(u, locale) }))],
      rng
    );
    return {
      key: `cur-${a.cca3}`,
      ...about(a, locale, "Which currency do people pay with?", "Womit wird hier bezahlt?", { en: "currency", de: "Währung" }),
      options: labels,
      correctId: "c",
      accepted: [currencyLabel(a.currencies[0], locale)],
      answerLabel: currencyLabel(a.currencies[0], locale),
      factCountry: a,
    };
  },
  // Which has more people?
  (a, pool, rng, locale) => {
    const other = sampleWith(pool.filter((c) => c.cca3 !== a.cca3 && c.population > 0 && c.population !== a.population), 1, rng)[0];
    if (!other || a.population <= 0) return null;
    const bigger = a.population >= other.population ? a : other;
    return {
      key: `pop-${a.cca3}-${other.cca3}`,
      ...alone(qt(locale, "Which country has more people?", "Welches Land hat mehr Einwohner?")),
      options: opts(countryOptions([a, other], locale), rng),
      correctId: bigger.cca3,
      accepted: [countryName(bigger, locale)],
      answerLabel: countryName(bigger, locale),
      factCountry: bigger,
    };
  },
  // Capital → country
  (a, pool, rng, locale) => {
    const withCap = pool.filter((c) => c.capital);
    if (!a.capital || withCap.length < 4) return null;
    const distract = sampleWith(withCap.filter((c) => c.cca3 !== a.cca3), 3, rng);
    return {
      key: `bycap-${a.cca3}`,
      question: qt(locale, "Which country's capital is this?", "Welches Land hat diese Hauptstadt?"),
      prompt: <p className="text-balance text-center font-display text-5xl font-bold leading-none lg:text-7xl">{capitalLabel(a, locale)}</p>,
      subject: `${capitalLabel(a, locale)}: ${qt(locale, "capital of which country?", "Hauptstadt von welchem Land?")}`,
      options: opts(countryOptions([a, ...distract], locale), rng),
      correctId: a.cca3,
      accepted: countryAccepted(a),
      answerLabel: countryName(a, locale),
      factCountry: a,
    };
  },
  // Which continent?
  (a, pool, rng, locale) => {
    if (!REGIONS.includes(a.region)) return null;
    // Four candidates for three slots: the leftover replaces a second valid continent.
    const others = shuffleWith(REGIONS.filter((r) => r !== a.region), rng);
    const distract = [...others.filter((r) => r !== secondRegion(a))].slice(0, 3);
    return {
      key: `cont-${a.cca3}`,
      ...about(a, locale, "Which continent is it on?", "Auf welchem Kontinent liegt das?", { en: "continent", de: "Kontinent" }),
      options: opts([a.region, ...distract].map((r) => ({ id: r, label: regionLabel(r, locale) })), rng),
      correctId: a.region,
      accepted: [regionLabel(a.region, locale)],
      answerLabel: regionLabel(a.region, locale),
      factCountry: a,
    };
  },
  // Official language
  (a, pool, rng, locale) => {
    if (!a.languages.length) return null;
    const own = defensibleLanguages(a);
    const correct = languageLabel(officialLanguages(a)[0], locale);
    const distract = Array.from(
      new Set(
        pool.flatMap((country) => country.languages).filter((language) => !a.languages.includes(language))
      )
    );
    if (distract.length < 3) return null;
    // Shuffle the raw list (stable random stream), then drop other valid answers and spelling variants.
    const wrong = [...new Set(shuffleWith(distract, rng).map(canonicalLanguage))].filter((language) => !own.has(language)).slice(0, 3);
    return {
      key: `lang-${a.cca3}`,
      ...about(a, locale, "Which is an official language?", "Welche Sprache ist hier Amtssprache?", { en: "official language", de: "Amtssprache" }),
      options: opts(
        [{ id: "c", label: correct }, ...wrong.map((l, i) => ({ id: `d${i}`, label: languageLabel(l, locale) }))],
        rng
      ),
      correctId: "c",
      accepted: [correct],
      answerLabel: correct,
      factCountry: a,
    };
  },
  // Which borders this country?
  (a, pool, rng, locale) => {
    if (!a.borders.length) return null;
    const nb = sampleWith(a.borders.map((b) => getCountryByCca3(b)).filter((country): country is Country => Boolean(country)), 1, rng)[0];
    if (!nb) return null;
    const distract = sampleWith(
      pool.filter((c) => c.cca3 !== a.cca3 && c.cca3 !== nb.cca3 && !a.borders.includes(c.cca3)),
      3,
      rng
    );
    return {
      key: `nb-${a.cca3}`,
      ...about(a, locale, "Which country borders it?", "Welches Land grenzt daran?", { en: "neighbour", de: "Nachbarland" }),
      options: opts(countryOptions([nb, ...distract], locale), rng),
      correctId: nb.cca3,
      accepted: countryAccepted(nb),
      answerLabel: countryName(nb, locale),
      factCountry: nb,
    };
  },
  // Which of these is landlocked? (answer must be landlocked)
  (a, pool, rng, locale) => {
    if (!a.landlocked) return null;
    const coast = pool.filter((c) => c.cca3 !== a.cca3 && !c.landlocked && c.borders.length > 0);
    if (coast.length < 3) return null;
    const distract = sampleWith(coast, 3, rng);
    return {
      key: `land-${a.cca3}`,
      ...alone(qt(locale, "Which of these countries is landlocked?", "Welches dieser Länder ist ein Binnenstaat?")),
      options: opts(countryOptions([a, ...distract], locale), rng),
      correctId: a.cca3,
      accepted: countryAccepted(a),
      answerLabel: countryName(a, locale),
      factCountry: a,
    };
  },
  // Which has the larger area? (2 options)
  (a, pool, rng, locale) => {
    const other = sampleWith(pool.filter((c) => c.cca3 !== a.cca3 && c.area > 0), 1, rng)[0];
    if (!other || a.area <= 0) return null;
    const bigger = a.area >= other.area ? a : other;
    return {
      key: `area-${a.cca3}-${other.cca3}`,
      ...alone(qt(locale, "Which country is larger by area?", "Welches Land hat die größere Fläche?")),
      options: opts(countryOptions([a, other], locale), rng),
      correctId: bigger.cca3,
      accepted: [countryName(bigger, locale)],
      answerLabel: countryName(bigger, locale),
      factCountry: bigger,
    };
  },
  // Smallest area among four (ties are rejected).
  (_a, pool, rng, locale) => {
    const four = sampleWith(pool.filter((country) => country.area > 0), 4, rng);
    if (four.length < 4) return null;
    const correct = uniqueExtreme(four, (country) => country.area, "min");
    if (!correct) return null;
    return {
      key: `min-area-${four.map((country) => country.cca3).sort().join("-")}`,
      ...alone(qt(locale, "Which country is the smallest by area?", "Welches Land hat die kleinste Fläche?")),
      options: opts(countryOptions(four, locale), rng),
      correctId: correct.cca3,
      accepted: countryAccepted(correct),
      answerLabel: countryName(correct, locale),
      factCountry: correct,
    };
  },
  // Smallest population among four (ties are rejected).
  (_a, pool, rng, locale) => {
    const four = sampleWith(pool.filter((country) => country.population > 0), 4, rng);
    if (four.length < 4) return null;
    const correct = uniqueExtreme(four, (country) => country.population, "min");
    if (!correct) return null;
    return {
      key: `min-pop-${four.map((country) => country.cca3).sort().join("-")}`,
      ...alone(qt(locale, "Which country has the smallest population?", "Welches Land hat die kleinste Bevölkerung?")),
      options: opts(countryOptions(four, locale), rng),
      correctId: correct.cca3,
      accepted: countryAccepted(correct),
      answerLabel: countryName(correct, locale),
      factCountry: correct,
    };
  },
  // Most land neighbours among four (ties are rejected).
  (_a, pool, rng, locale) => {
    const four = sampleWith(pool.filter((country) => country.borders.length > 0), 4, rng);
    if (four.length < 4) return null;
    const correct = uniqueExtreme(four, landNeighbourCount, "max");
    if (!correct) return null;
    return {
      key: `max-borders-${four.map((country) => country.cca3).sort().join("-")}`,
      ...alone(qt(locale, "Which country has the most land neighbours?", "Welches Land hat die meisten Landnachbarn?")),
      options: opts(countryOptions(four, locale), rng),
      correctId: correct.cca3,
      accepted: countryAccepted(correct),
      answerLabel: countryName(correct, locale),
      factCountry: correct,
    };
  },
  // Exact border count with unique numeric distractors.
  (a, _pool, rng, locale) => {
    if (hasDisputedNeighbourCount(a)) return null;
    const count = landNeighbourCount(a);
    const values = borderCountOptions(count, rng);
    if (!values) return null;
    const correct = String(count);
    return {
      key: `border-count-${a.cca3}`,
      ...about(a, locale, "How many countries border it?", "An wie viele Länder grenzt es?", { en: "land neighbours", de: "Nachbarländer" }),
      options: values.map((value) => ({ id: String(value), label: String(value) })),
      correctId: correct,
      accepted: [correct],
      answerLabel: correct,
      factCountry: a,
    };
  },
  // Island/no-land-border country among mainland distractors.
  (a, pool, rng, locale) => {
    const islands = pool.filter((country) => country.borders.length === 0 && !country.landlocked);
    const mainland = pool.filter((country) => country.borders.length > 0);
    if (!islands.length || mainland.length < 3) return null;
    const correct = islands.find((country) => country.cca3 === a.cca3) ?? sampleWith(islands, 1, rng)[0];
    const distractors = sampleWith(mainland, 3, rng);
    return {
      key: `island-${correct.cca3}`,
      ...alone(qt(locale, "Which of these countries has no land border?", "Welches dieser Länder hat keine Landgrenze?")),
      options: opts(countryOptions([correct, ...distractors], locale), rng),
      correctId: correct.cca3,
      accepted: countryAccepted(correct),
      answerLabel: countryName(correct, locale),
      factCountry: correct,
    };
  },
  // Southern-hemisphere country among northern distractors.
  (a, pool, rng, locale) => {
    const south = pool.filter((country) => country.latlng && country.latlng[0] < 0);
    const north = pool.filter((country) => country.latlng && country.latlng[0] > 0);
    if (!south.length || north.length < 3) return null;
    const correct = south.find((country) => country.cca3 === a.cca3) ?? sampleWith(south, 1, rng)[0];
    const distractors = shuffleWith(north, rng).filter((country) => !crossesEquator(country)).slice(0, 3);
    return {
      key: `southern-${correct.cca3}`,
      ...alone(qt(locale, "Which country lies in the Southern Hemisphere?", "Welches Land liegt auf der Südhalbkugel?")),
      options: opts(countryOptions([correct, ...distractors], locale), rng),
      correctId: correct.cca3,
      accepted: countryAccepted(correct),
      answerLabel: countryName(correct, locale),
      factCountry: correct,
    };
  },
  // Curated "did you know" fact question (ignores `a`, picks from the library).
  (_a, pool, rng, locale, maxFactTier) => {
    const cand = eligibleFactQuestions(pool, maxFactTier);
    if (!cand.length) return null;
    const fq = sampleWith(cand, 1, rng)[0];
    const ans = getCountryByCca3(fq.cca3);
    if (!ans) return null;
    const distract = sampleWith(pool.filter((c) => c.cca3 !== ans.cca3), 3, rng);
    if (distract.length < 3) return null;
    return {
      key: `fact-${fq.cca3}-${seedFromKey(fq.q.en)}`,
      ...alone(qt(locale, fq.q.en, fq.q.de)),
      options: opts(countryOptions([ans, ...distract], locale, false), rng),
      correctId: ans.cca3,
      accepted: countryAccepted(ans),
      answerLabel: countryName(ans, locale),
      factCountry: ans,
    };
  },
];

export const CHALLENGE_BUILDER_COUNT = builders.length;

function isValidChoiceRound(round: QuizRound): boolean {
  if (!round.options?.length) return true;
  const ids = round.options.map((option) => option.id);
  const labels = round.options.map((option) => option.label);
  return new Set(ids).size === ids.length
    && new Set(labels).size === labels.length
    && ids.filter((id) => id === round.correctId).length === 1;
}

/** Build a deterministic set of challenge rounds. */
function generateChallengeRounds(
  key: string,
  locale: Locale,
  count: number,
  difficulty: Difficulty
): QuizRound[] {
  const rng = mulberry32(seedFromKey(key));
  const pool = withCapital(poolForDifficulty(difficulty));
  const answers = sampleWith(pool, pool.length, rng);
  const rounds: QuizRound[] = [];
  const usedKeys = new Set<string>();
  const usedAnswerCountries = new Set<string>();
  const builderUses = Array.from({ length: builders.length }, () => 0);
  const maxFactTier = maxFactTierForDifficulty(difficulty);
  let attempt = 0;

  while (rounds.length < count && attempt < answers.length * 4) {
    const answer = answers[attempt % answers.length];
    const offset = attempt % builders.length;
    const order = builders.map((_, index) => index).sort((left, right) =>
      builderUses[left] - builderUses[right]
      || ((left - offset + builders.length) % builders.length) - ((right - offset + builders.length) % builders.length)
    );
    for (const index of order) {
      const round = builders[index](answer, pool, rng, locale, maxFactTier);
      const answerCountry = round?.factCountry?.cca3;
      if (!round || usedKeys.has(round.key) || (answerCountry && usedAnswerCountries.has(answerCountry)) || !isValidChoiceRound(round)) continue;
      usedKeys.add(round.key);
      if (answerCountry) usedAnswerCountries.add(answerCountry);
      builderUses[index] += 1;
      rounds.push(round);
      break;
    }
    attempt += 1;
  }

  // Safe deterministic fallback: flags have unique country IDs/names and can
  // fill any remaining slots without weakening the integrity guarantees.
  for (const answer of answers) {
    if (rounds.length >= count) break;
    if (usedAnswerCountries.has(answer.cca3)) continue;
    const round = builders[0](answer, pool, rng, locale, maxFactTier);
    if (!round || usedKeys.has(round.key) || !isValidChoiceRound(round)) continue;
    usedKeys.add(round.key);
    usedAnswerCountries.add(answer.cca3);
    rounds.push(round);
  }
  return rounds;
}

/** The day's 8-round mixed challenge (medium difficulty). */
export function generateDailyRounds(key: string, locale: Locale): QuizRound[] {
  return generateChallengeRounds(key, locale, DAILY_COUNT, "medium");
}

/** The week's longer, harder 20-round challenge. */
export function generateWeeklyRounds(key: string, locale: Locale): QuizRound[] {
  return generateChallengeRounds(`week-${key}`, locale, WEEKLY_COUNT, "hard");
}

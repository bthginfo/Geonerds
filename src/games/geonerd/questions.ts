import type { Country, Locale } from "@/lib/types";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { CITIES } from "@/games/capitals/cities";
import { formatMetric, metricValue, type Metric } from "@/games/higher-lower/pairs";
import type { Recent } from "@/games/recent";
import { crossesEquator, flagTwin, hasDisputedNeighbourCount, landNeighbourCount, secondRegion } from "@/games/round-utils";
import { currencyLabel, simplifyCurrency } from "@/lib/currency";
import { FACT_QUESTIONS } from "@/lib/fact-questions";
import { defensibleLanguages, languageLabel, officialLanguages } from "@/lib/languages";
import { createSeededRandom } from "@/lib/random";
import { regionLabel } from "@/lib/regions";
import { pickOne, sample, shuffle } from "@/lib/utils";

export interface GnQuestion {
  /** The same in every language, e.g. "capital:DEU". */
  key: string;
  text: string;
  /** What the question is about, shown above it: names never have to be bent into a sentence. */
  about?: string;
  /** Flag of that country, or the flag to be recognised. */
  flag?: string;
  /** The flag is the question. */
  flagOnly?: boolean;
  options: string[];
  correctIndex: number;
  /** Countries behind the options; their flags appear with the answer. */
  optionCodes?: (string | undefined)[];
  /** A word on every option once the question is settled: the wrong ones teach something too. */
  notes?: string[];
  /** One sentence for the explanation. */
  explain?: string;
  points: number;
  /** Country this question is about: it is located on the globe and counts for the collection. */
  factCca3?: string;
}

interface Context {
  pool: Country[];
  locale: Locale;
  round: number;
  factTier: 1 | 2 | 3;
  random: () => number;
}
type Draft = Omit<GnQuestion, "points">;
type Builder = (context: Context) => Draft | null;

const CONTINENTS = ["Africa", "Americas", "Asia", "Europe", "Oceania"];
/** Reaching across so many latitudes that "further north" would be a matter of taste. */
const VAST_KM2 = 1_500_000;

const say = (locale: Locale, de: string, en: string) => (locale === "de" ? de : en);
const codes = (countries: readonly Country[]) => countries.map((country) => country.cca3).sort().join("-");

/** The higher up, the closer the wrong answers lie to the right one. */
function others(answer: Country, candidates: readonly Country[], { round, random }: Context, count = 3): Country[] {
  const rest = candidates.filter((country) => country !== answer);
  const near = round >= 9 ? rest.filter((country) => country.subregion === answer.subregion) : round >= 4 ? rest.filter((country) => country.region === answer.region) : [];
  const picked = sample(near, count, random);
  return picked.length === count ? picked : [...picked, ...sample(rest.filter((country) => !picked.includes(country)), count - picked.length, random)];
}

/** Four countries to choose from. */
function countryQuestion(kind: string, text: string, answer: Country, wrong: readonly Country[], { locale, random }: Context, extra: Partial<Draft> & { note?: (country: Country) => string } = {}): Draft | null {
  if (wrong.length < 3) return null;
  const { note, ...rest } = extra;
  const order = shuffle([answer, ...wrong.slice(0, 3)], random);
  return {
    key: `${kind}:${codes(order)}`, text, options: order.map((country) => countryName(country, locale)), correctIndex: order.indexOf(answer),
    optionCodes: order.map((country) => country.cca3), notes: note && order.map(note), factCca3: answer.cca3, ...rest,
  };
}

/** Four words or numbers to choose from, about one country. */
function wordQuestion(kind: string, text: string, about: Country, answer: string, wrong: readonly string[], { locale, random }: Context, extra: Partial<Draft> = {}): Draft | null {
  const options = shuffle([answer, ...wrong], random);
  if (new Set(options).size !== 4) return null;
  return { key: `${kind}:${about.cca3}`, text, about: countryName(about, locale), flag: about.flag, options, correctIndex: options.indexOf(answer), factCca3: about.cca3, ...extra };
}

/** How clearly the winner of a comparison stands out: never a coin toss, less and less of a giveaway. */
function gapFor(round: number): { min: number; max: number } {
  if (round < 3) return { min: 1.6, max: 60 };
  if (round < 6) return { min: 1.4, max: 15 };
  if (round < 10) return { min: 1.25, max: 7 };
  return { min: 1.15, max: 3.5 };
}

function extreme(metric: Metric, kind: string, text: (locale: Locale) => string, most: boolean): Builder {
  return (context) => {
    const { pool, locale, round, random } = context, { min, max } = gapFor(round);
    const candidates = pool.filter((country) => metricValue(country, metric) > 0);
    for (let tries = 0; tries < 14; tries++) {
      const four = sample(candidates, 4, random).sort((a, b) => (metricValue(b, metric) - metricValue(a, metric)) * (most ? 1 : -1));
      if (four.length < 4) return null;
      const first = metricValue(four[0], metric), second = metricValue(four[1], metric), ratio = most ? first / second : second / first;
      if (ratio < min || ratio > max) continue;
      return countryQuestion(kind, text(locale), four[0], four.slice(1), context, { note: (country) => formatMetric(metricValue(country, metric), metric, locale) });
    }
    return null;
  };
}

function outermost(kind: string, text: (locale: Locale) => string, sign: 1 | -1): Builder {
  return (context) => {
    const { pool, locale, random } = context;
    const candidates = pool.filter((country) => country.latlng && country.area < VAST_KM2);
    for (let tries = 0; tries < 14; tries++) {
      const four = sample(candidates, 4, random).sort((a, b) => (b.latlng![0] - a.latlng![0]) * sign);
      if (four.length < 4) return null;
      if ((four[0].latlng![0] - four[1].latlng![0]) * sign < 6) continue;
      return countryQuestion(kind, text(locale), four[0], four.slice(1), context, { note: (country) => latitude(country.latlng![0], locale) });
    }
    return null;
  };
}

function latitude(value: number, locale: Locale): string {
  const degrees = Math.round(Math.abs(value));
  if (!degrees) return say(locale, "am Äquator", "on the equator");
  return `${degrees}° ${value > 0 ? say(locale, "Nord", "north") : say(locale, "Süd", "south")}`;
}

const neighboursOf = (country: Country) => country.borders.map((code) => getCountryByCca3(code)).filter((entry): entry is Country => Boolean(entry));

const builders: Record<string, Builder> = {
  capital(context) {
    const { pool, locale, round, random } = context, withCapital = pool.filter((country) => country.capital);
    if (withCapital.length < 4) return null;
    const answer = pickOne(withCapital, random), correct = capitalLabel(answer, locale);
    const wrong = others(answer, withCapital, context);
    const labels = wrong.map((country) => capitalLabel(country, locale)), homes = wrong.map((country) => countryName(country, locale)), flags: (string | undefined)[] = wrong.map((country) => country.cca3);
    // Higher up, the country's own big city is among the choices: Zurich, Sydney, Istanbul.
    const big = CITIES[answer.cca3]?.filter((city) => (city.tier ?? 1) < 3), city = big?.length ? pickOne(big, random) : undefined;
    const trick = city && (locale === "de" ? city.de ?? city.en : city.en);
    if (round >= 5 && trick && !labels.includes(trick)) { labels[0] = trick; homes[0] = say(locale, "keine Hauptstadt", "not the capital"); flags[0] = answer.cca3; }
    const options = shuffle([correct, ...labels], random);
    if (new Set(options).size !== 4) return null;
    const at = (label: string) => labels.indexOf(label);
    return {
      key: `capital:${answer.cca3}`, text: say(locale, "Wie heißt die Hauptstadt?", "What is the capital?"), about: countryName(answer, locale), flag: answer.flag, options, correctIndex: options.indexOf(correct),
      optionCodes: options.map((label) => (label === correct ? answer.cca3 : flags[at(label)])), notes: options.map((label) => (label === correct ? countryName(answer, locale) : homes[at(label)])), factCca3: answer.cca3,
    };
  },
  countryByCapital(context) {
    const { pool, locale, random } = context, withCapital = pool.filter((country) => country.capital);
    if (withCapital.length < 4) return null;
    // Mexico City or Kuwait City would give themselves away.
    const answer = pickOne(withCapital.filter((country) => !tellsCountry(country)), random);
    if (!answer) return null;
    return countryQuestion("countryByCapital", say(locale, `Welches Land hat die Hauptstadt ${capitalLabel(answer, locale)}?`, `Which country has the capital ${capitalLabel(answer, locale)}?`), answer, others(answer, withCapital, context), context, { key: `countryByCapital:${answer.cca3}`, note: (country) => capitalLabel(country, locale) });
  },
  flag(context) {
    const { pool, locale, random } = context, answer = pickOne(pool, random);
    if (!answer) return null;
    const wrong = others(answer, pool.filter((country) => country.cca3 !== flagTwin(answer.cca3)), context);
    return countryQuestion("flag", say(locale, "Zu welchem Land gehört diese Flagge?", "Which country has this flag?"), answer, wrong, context, { key: `flag:${answer.cca3}`, flag: answer.flag, flagOnly: true });
  },
  continent(context) {
    const { pool, locale, random } = context, answer = pickOne(pool.filter((country) => CONTINENTS.includes(country.region)), random);
    if (!answer) return null;
    const wrong = sample(CONTINENTS.filter((region) => region !== answer.region && region !== secondRegion(answer)), 3, random);
    return wordQuestion("continent", say(locale, "Auf welchem Kontinent liegt dieses Land?", "Which continent is this country on?"), answer, regionLabel(answer.region, locale), wrong.map((region) => regionLabel(region, locale)), context);
  },
  notInRegion(context) {
    const { pool, locale, random } = context, region = pickOne(CONTINENTS, random);
    const inside = pool.filter((country) => country.region === region), outside = pool.filter((country) => country.region !== region && secondRegion(country) !== region);
    if (inside.length < 3 || !outside.length) return null;
    const answer = pickOne(outside, random), name = regionLabel(region, locale);
    return countryQuestion("notInRegion", say(locale, `Welches dieser Länder liegt nicht in ${name}?`, `Which of these countries is not in ${region === "Americas" ? "the Americas" : name}?`), answer, sample(inside, 3, random), context, { note: (country) => regionLabel(country.region, locale) });
  },
  currency(context) {
    const { pool, locale, random } = context, withCurrency = pool.filter((country) => country.currencies.length);
    const answer = pickOne(withCurrency, random);
    if (!answer) return null;
    // The base unit only, so the adjective never gives the country away.
    const unit = simplifyCurrency(answer.currencies[0]);
    const wrong = [...new Set(withCurrency.map((country) => simplifyCurrency(country.currencies[0])))].filter((other) => !answer.currencies.map(simplifyCurrency).includes(other));
    return wordQuestion("currency", say(locale, "Womit bezahlt man hier?", "What do people pay with here?"), answer, currencyLabel(unit, locale), sample(wrong, 3, random).map((other) => currencyLabel(other, locale)), context);
  },
  language(context) {
    const { pool, locale, round, random } = context, answer = pickOne(pool.filter((country) => country.languages.length), random);
    if (!answer) return null;
    const own = defensibleLanguages(answer), near = round >= 9 ? COUNTRIES.filter((country) => country.region === answer.region) : pool;
    const wrong = [...new Set(near.flatMap(officialLanguages))].filter((language) => !own.has(language));
    const spoken = officialLanguages(answer).map((language) => languageLabel(language, locale));
    return wordQuestion("language", say(locale, "Welche Sprache ist hier Amtssprache?", "Which language is official here?"), answer, spoken[0], sample(wrong, 3, random).map((language) => languageLabel(language, locale)), context,
      spoken.length > 1 ? { explain: `${say(locale, "Amtssprachen", "Official languages")}: ${spoken.join(", ")}` } : {});
  },
  largestArea: extreme("area", "largestArea", (locale) => say(locale, "Welches dieser Länder ist am größten?", "Which of these countries is the largest?"), true),
  smallestArea: extreme("area", "smallestArea", (locale) => say(locale, "Welches dieser Länder ist am kleinsten?", "Which of these countries is the smallest?"), false),
  largestPop: extreme("population", "largestPop", (locale) => say(locale, "Wo leben die meisten Menschen?", "Where do the most people live?"), true),
  smallestPop: extreme("population", "smallestPop", (locale) => say(locale, "Wo leben die wenigsten Menschen?", "Where do the fewest people live?"), false),
  highestDensity: extreme("density", "highestDensity", (locale) => say(locale, "Welches Land ist am dichtesten besiedelt?", "Which country is the most densely populated?"), true),
  largestGdp: extreme("gdp", "largestGdp", (locale) => say(locale, "Welches Land hat die größte Wirtschaftsleistung?", "Which country has the largest economy?"), true),
  richest: extreme("gdpPerHead", "richest", (locale) => say(locale, "Wo ist die Wirtschaftsleistung pro Kopf am höchsten?", "Where is economic output per person the highest?"), true),
  northernmost: outermost("northernmost", (locale) => say(locale, "Welches dieser Länder liegt am weitesten im Norden?", "Which of these countries lies furthest north?"), 1),
  southernmost: outermost("southernmost", (locale) => say(locale, "Welches dieser Länder liegt am weitesten im Süden?", "Which of these countries lies furthest south?"), -1),
  neighbor(context) {
    const { pool, locale, random } = context, about = pickOne(pool.filter((country) => neighboursOf(country).length), random);
    if (!about) return null;
    const answer = pickOne(neighboursOf(about), random);
    const wrong = others(answer, COUNTRIES.filter((country) => country !== about && country.borders.length > 0 && !about.borders.includes(country.cca3) && country.difficulty <= Math.max(2, about.difficulty)), context);
    return countryQuestion("neighbor", say(locale, "Welches Land grenzt daran?", "Which country borders it?"), answer, wrong, context, { key: `neighbor:${about.cca3}`, about: countryName(about, locale), flag: about.flag, factCca3: about.cca3, explain: neighbourList(about, locale) });
  },
  bordersBoth(context) {
    const { pool, locale, random } = context, answer = pickOne(pool.filter((country) => neighboursOf(country).length >= 2), random);
    if (!answer) return null;
    const [one, two] = sample(neighboursOf(answer), 2, random);
    const wrong = COUNTRIES.filter((country) => country !== answer && country !== one && country !== two && !(country.borders.includes(one.cca3) && country.borders.includes(two.cca3)));
    // Those that touch only one of the two are the tempting ones.
    const tempting = wrong.filter((country) => country.borders.includes(one.cca3) || country.borders.includes(two.cca3));
    const picked = sample(tempting, 3, random);
    return countryQuestion("bordersBoth", say(locale, "Welches Land grenzt an beide?", "Which country borders both?"), answer, [...picked, ...sample(wrong.filter((country) => !picked.includes(country) && country.region === answer.region), 3 - picked.length, random)], context,
      { key: `bordersBoth:${answer.cca3}:${codes([one, two])}`, about: say(locale, `${countryName(one, locale)} und ${countryName(two, locale)}`, `${countryName(one, locale)} and ${countryName(two, locale)}`) });
  },
  landlocked(context) {
    const { pool, locale, random } = context, inland = pool.filter((country) => country.landlocked), coast = pool.filter((country) => !country.landlocked && country.borders.length > 0);
    if (!inland.length) return null;
    const answer = pickOne(inland, random);
    return countryQuestion("landlocked", say(locale, "Welches dieser Länder hat keinen Zugang zum Ozean?", "Which of these countries has no access to the ocean?"), answer, others(answer, coast, context), context, { explain: neighbourList(answer, locale) });
  },
  mostNeighbours(context) {
    const { pool, locale, random } = context, candidates = pool.filter((country) => country.borders.length > 0 && !hasDisputedNeighbourCount(country));
    const four = sample(candidates, 4, random).sort((a, b) => landNeighbourCount(b) - landNeighbourCount(a));
    if (four.length < 4 || landNeighbourCount(four[0]) === landNeighbourCount(four[1])) return null;
    return countryQuestion("mostNeighbours", say(locale, "Welches dieser Länder hat die meisten Nachbarländer?", "Which of these countries has the most neighbours?"), four[0], four.slice(1), context, { note: (country) => String(landNeighbourCount(country)), explain: neighbourList(four[0], locale) });
  },
  island(context) {
    const { pool, locale, random } = context, islands = pool.filter((country) => country.borders.length === 0 && !country.landlocked), mainland = pool.filter((country) => country.borders.length > 0);
    if (!islands.length) return null;
    const answer = pickOne(islands, random);
    return countryQuestion("island", say(locale, "Welches dieser Länder hat keine Landgrenze?", "Which of these countries has no land border?"), answer, others(answer, mainland, context), context);
  },
  southern(context) {
    const { pool, locale, random } = context, south = pool.filter((country) => country.latlng && country.latlng[0] < 0 && !crossesEquator(country)), north = pool.filter((country) => country.latlng && country.latlng[0] > 0 && !crossesEquator(country));
    if (!south.length) return null;
    const answer = pickOne(south, random);
    return countryQuestion("southern", say(locale, "Welches dieser Länder liegt auf der Südhalbkugel?", "Which of these countries is in the southern hemisphere?"), answer, sample(north, 3, random), context, { note: (country) => latitude(country.latlng![0], locale) });
  },
  borderCount(context) {
    const { pool, locale, random } = context, about = pickOne(pool.filter((country) => country.borders.length > 0 && !hasDisputedNeighbourCount(country)), random);
    if (!about) return null;
    const real = landNeighbourCount(about), first = Math.max(1, real - Math.floor(random() * 4));
    // In order, and the right number is not always in the same place.
    const options = Array.from({ length: 4 }, (_, index) => String(first + index));
    return { key: `borderCount:${about.cca3}`, text: say(locale, "An wie viele Länder grenzt dieses Land?", "How many countries does this country border?"), about: countryName(about, locale), flag: about.flag, options, correctIndex: options.indexOf(String(real)), factCca3: about.cca3, explain: neighbourList(about, locale) };
  },
  populationOf(context) {
    const { pool, locale, round, random } = context, about = pickOne(pool, random);
    if (!about) return null;
    const step = round < 10 ? 3 : 2.2, place = Math.floor(random() * 4);
    const options = Array.from({ length: 4 }, (_, index) => formatMetric(Number((about.population * step ** (index - place)).toPrecision(2)), "population", locale));
    if (new Set(options).size !== 4) return null;
    return { key: `populationOf:${about.cca3}`, text: say(locale, "Wie viele Menschen leben hier ungefähr?", "Roughly how many people live here?"), about: countryName(about, locale), flag: about.flag, options, correctIndex: place, factCca3: about.cca3 };
  },
  // Curated "did you know" question; the answer is a country.
  factTrivia(context) {
    const { pool, locale, factTier, random } = context, inPool = new Set(pool.map((country) => country.cca3));
    const at = pickOne(FACT_QUESTIONS.map((_, index) => index).filter((index) => FACT_QUESTIONS[index].tier <= factTier && inPool.has(FACT_QUESTIONS[index].cca3)), random);
    if (at === undefined) return null;
    const fact = FACT_QUESTIONS[at], answer = getCountryByCca3(fact.cca3)!;
    return countryQuestion("fact", locale === "de" ? fact.q.de : fact.q.en, answer, others(answer, pool, context), context, { key: `fact:${fact.cca3}:${at}` });
  },
};

export const GN_BUILDER_COUNT = Object.keys(builders).length;

/** Kuwait and Kuwait City, Mexico and Mexico City: no question at all, in either language. */
function tellsCountry(country: Country): boolean {
  return (["de", "en"] as const).some((locale) => {
    const capital = capitalLabel(country, locale).toLowerCase(), name = countryName(country, locale).toLowerCase();
    return capital.includes(name.slice(0, 5)) || name.includes(capital.slice(0, 5));
  });
}

function neighbourList(country: Country, locale: Locale): string {
  const list = neighboursOf(country);
  return `${say(locale, "Nachbarn", "Neighbours")}: ${list.map((entry) => countryName(entry, locale)).join(", ")}`;
}

const WARM_UP = ["capital", "continent", "flag", "largestArea", "largestPop", "factTrivia"];
const MIDDLE = [...WARM_UP, "currency", "countryByCapital", "smallestArea", "island", "notInRegion"];
const UPPER = ["capital", "flag", "countryByCapital", "currency", "language", "largestArea", "largestPop", "highestDensity", "largestGdp", "northernmost", "southernmost", "smallestArea", "smallestPop", "neighbor", "landlocked", "southern", "notInRegion", "populationOf", "factTrivia"];
const TOP = ["capital", "flag", "countryByCapital", "currency", "language", "neighbor", "bordersBoth", "landlocked", "smallestPop", "southern", "mostNeighbours", "borderCount", "highestDensity", "richest", "largestGdp", "northernmost", "southernmost", "populationOf", "factTrivia"];
const kindsFor = (round: number) => (round < 3 ? WARM_UP : round < 6 ? MIDDLE : round < 10 ? UPPER : TOP);

/** The first questions are about countries everybody knows, the last ones about those hardly anybody does. */
function poolFor(round: number): Country[] {
  const max = round < 2 ? 1 : round < 5 ? 2 : round < 9 ? 3 : 4, min = round < 10 ? 1 : round < 14 ? 2 : 3;
  return COUNTRIES.filter((country) => country.difficulty >= min && country.difficulty <= max);
}

export const kindOf = (key: string) => key.split(":")[0];

export function generateQuestion(round: number, locale: Locale, seen: ReadonlySet<string> = new Set(), random: () => number = Math.random, avoidKinds: readonly string[] = []): GnQuestion {
  const context: Context = { pool: poolFor(round), locale, round, factTier: round < 3 ? 1 : round < 8 ? 2 : 3, random };
  const points = 100 + round * 50, kinds = kindsFor(round);
  for (let tries = 0; tries < 40; tries++) {
    const question = builders[pickOne(kinds, random)](context);
    if (question && !seen.has(question.key) && (tries > 24 || !avoidKinds.includes(kindOf(question.key)))) return { ...question, points };
  }
  // Every kind failed or was asked before: a capital from anywhere.
  for (;;) {
    const question = builders.capital({ ...context, pool: COUNTRIES });
    if (question) return { ...question, points };
  }
}

/**
 * All questions of a run. They depend only on the seed and the history: the
 * question that replaces a swapped one waits in reserve, so the same run can be
 * dealt again to practise its mistakes.
 */
export function questionDeck(seed: string, locale: Locale, recent?: Recent): (round: number, spare?: boolean) => GnQuestion {
  const dealt: { main: GnQuestion; spare: GnQuestion }[] = [], seen = new Set(recent?.seen), kinds: string[] = [];
  return (round, spare = false) => {
    while (dealt.length <= round) {
      const at = dealt.length, random = createSeededRandom(`${seed}:quiz-show:${at}`);
      const deal = () => {
        const question = generateQuestion(at, locale, seen, random, kinds.slice(-3));
        seen.add(question.key);
        kinds.push(kindOf(question.key));
        return question;
      };
      dealt.push({ main: deal(), spare: deal() });
    }
    return spare ? dealt[round].spare : dealt[round].main;
  };
}

/** The questions with these keys, in the order of the run. */
export function pickFromDeck(deck: (round: number, spare?: boolean) => GnQuestion, keys: ReadonlySet<string>, limit = 120): GnQuestion[] {
  const found: GnQuestion[] = [];
  for (let round = 0; round < limit && found.length < keys.size; round++) for (const spare of [false, true]) { const question = deck(round, spare); if (keys.has(question.key)) found.push(question); }
  return found;
}

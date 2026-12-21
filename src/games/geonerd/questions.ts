import type { Country, Locale } from "@/lib/types";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { translate } from "@/i18n/messages";
import { currencyLabel, simplifyCurrency } from "@/lib/currency";
import { defensibleLanguages, languageLabel, officialLanguages } from "@/lib/languages";
import { crossesEquator, hasDisputedNeighbourCount, landNeighbourCount, secondRegion } from "@/games/round-utils";
import { FACT_QUESTIONS } from "@/lib/fact-questions";
import { sample, shuffle, pickOne } from "@/lib/utils";

export interface GnQuestion {
  text: string;
  options: string[];
  correctIndex: number;
  points: number;
  /** Country this question is about — used to show a fun fact after answering. */
  factCca3?: string;
}

const CONTINENTS = ["Africa", "Americas", "Asia", "Europe", "Oceania"];

function build(options: string[], correct: string): { options: string[]; correctIndex: number } {
  const opts = shuffle(options);
  return { options: opts, correctIndex: opts.indexOf(correct) };
}

type Builder = (pool: Country[], locale: Locale, maxFactTier: 1 | 2 | 3) => Omit<GnQuestion, "points"> | null;

function uniqueMaximum(pool: readonly Country[], value: (country: Country) => number): Country | null {
  if (pool.length < 4) return null;
  const sorted = [...pool].sort((a, b) => value(b) - value(a));
  return value(sorted[0]) === value(sorted[1]) ? null : sorted[0];
}

const builders: Record<string, Builder> = {
  capital(pool, locale) {
    const withCap = pool.filter((c) => c.capital);
    if (withCap.length < 4) return null;
    const c = pickOne(withCap);
    const distract = sample(withCap.filter((x) => x.cca3 !== c.cca3), 3).map((x) => capitalLabel(x, locale));
    const correct = capitalLabel(c, locale);
    if (distract.includes(correct)) return null;
    const { options, correctIndex } = build([correct, ...distract], correct);
    return { text: translate(locale, "gn.q.capital", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  countryByCapital(pool, locale) {
    const withCap = pool.filter((c) => c.capital);
    if (withCap.length < 4) return null;
    const c = pickOne(withCap);
    const distract = sample(withCap.filter((x) => x.cca3 !== c.cca3), 3).map((x) => countryName(x, locale));
    const correct = countryName(c, locale);
    const { options, correctIndex } = build([correct, ...distract], correct);
    return { text: translate(locale, "gn.q.countryByCapital", { cap: capitalLabel(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  continent(pool, locale) {
    const c = pickOne(pool.filter((x) => CONTINENTS.includes(x.region)));
    if (!c) return null;
    const others = CONTINENTS.filter((r) => r !== c.region && r !== secondRegion(c));
    const opts = [c.region, ...sample(others, 3)].map((r) => translate(locale, `scope.${r}`));
    const correct = translate(locale, `scope.${c.region}`);
    const { options, correctIndex } = build(opts, correct);
    return { text: translate(locale, "gn.q.continent", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  currency(pool, locale) {
    const withCur = pool.filter((c) => c.currencies.length);
    if (withCur.length < 4) return null;
    const c = pickOne(withCur);
    // Use the base unit so the country adjective never gives the answer away.
    const correct = simplifyCurrency(c.currencies[0]);
    const distract = Array.from(
      new Set(
        withCur
          .filter((x) => x.cca3 !== c.cca3)
          .map((x) => simplifyCurrency(x.currencies[0]))
          .filter((u) => u !== correct)
      )
    );
    if (distract.length < 3) return null;
    const label = currencyLabel(c.currencies[0], locale);
    const { options, correctIndex } = build([label, ...sample(distract, 3).map((unit) => currencyLabel(unit, locale))], label);
    return { text: translate(locale, "gn.q.currency", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  language(pool, locale) {
    const withLang = pool.filter((c) => c.languages.length);
    if (withLang.length < 4) return null;
    const c = pickOne(withLang);
    const correct = languageLabel(officialLanguages(c)[0], locale);
    const own = defensibleLanguages(c);
    const candidates = [...new Set(withLang.flatMap(officialLanguages))].filter((language) => !own.has(language));
    const distract = sample(candidates, 3).map((language) => languageLabel(language, locale));
    if (distract.length < 3) return null;
    const { options, correctIndex } = build([correct, ...distract], correct);
    return { text: translate(locale, "gn.q.language", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  largestArea(pool, locale) {
    const four = sample(pool.filter((c) => c.area > 0), 4);
    if (four.length < 4) return null;
    const correct = four.reduce((a, b) => (b.area > a.area ? b : a));
    const { options, correctIndex } = build(four.map((c) => countryName(c, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.largestArea"), options, correctIndex, factCca3: correct.cca3 };
  },
  largestPop(pool, locale) {
    const four = sample(pool.filter((c) => c.population > 0), 4);
    if (four.length < 4) return null;
    const correct = four.reduce((a, b) => (b.population > a.population ? b : a));
    const { options, correctIndex } = build(four.map((c) => countryName(c, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.largestPop"), options, correctIndex, factCca3: correct.cca3 };
  },
  highestDensity(pool, locale) {
    const four = sample(pool.filter((country) => country.population > 0 && country.area > 0), 4);
    const correct = uniqueMaximum(four, (country) => country.population / country.area);
    if (!correct) return null;
    const { options, correctIndex } = build(four.map((country) => countryName(country, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.highestDensity"), options, correctIndex, factCca3: correct.cca3 };
  },
  largestGdp(pool, locale) {
    const four = sample(pool.filter((country) => (country.gdp ?? 0) > 0), 4);
    const correct = uniqueMaximum(four, (country) => country.gdp ?? 0);
    if (!correct) return null;
    const { options, correctIndex } = build(four.map((country) => countryName(country, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.largestGdp"), options, correctIndex, factCca3: correct.cca3 };
  },
  northernmost(pool, locale) {
    const four = sample(pool.filter((country) => country.latlng && Number.isFinite(country.latlng[0])), 4);
    const correct = uniqueMaximum(four, (country) => country.latlng?.[0] ?? -90);
    if (!correct) return null;
    const { options, correctIndex } = build(four.map((country) => countryName(country, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.northernmost"), options, correctIndex, factCca3: correct.cca3 };
  },
  neighbor(pool, locale) {
    const c = pickOne(pool.filter((x) => x.borders.length));
    if (!c) return null;
    const nb = pickOne(c.borders.map((b) => getCountryByCca3(b)).filter((country): country is Country => Boolean(country)));
    if (!nb) return null;
    const nonNeighbors = COUNTRIES.filter((x) => x.cca3 !== c.cca3 && !c.borders.includes(x.cca3));
    const distract = sample(nonNeighbors, 3).map((x) => countryName(x, locale));
    const correct = countryName(nb, locale);
    const { options, correctIndex } = build([correct, ...distract], correct);
    return { text: translate(locale, "gn.q.neighbor", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  landlocked(pool, locale) {
    const land = pool.filter((c) => c.landlocked);
    const coast = pool.filter((c) => !c.landlocked && c.borders.length > 0);
    if (!land.length || coast.length < 3) return null;
    const correct = pickOne(land);
    const distract = sample(coast, 3);
    const { options, correctIndex } = build(
      [correct, ...distract].map((c) => countryName(c, locale)),
      countryName(correct, locale)
    );
    return { text: translate(locale, "gn.q.landlocked"), options, correctIndex, factCca3: correct.cca3 };
  },
  smallestArea(pool, locale) {
    const four = sample(pool.filter((c) => c.area > 0), 4);
    if (four.length < 4) return null;
    const correct = four.reduce((a, b) => (b.area < a.area ? b : a));
    if (four.filter((c) => c.area === correct.area).length > 1) return null;
    const { options, correctIndex } = build(four.map((c) => countryName(c, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.smallestArea"), options, correctIndex, factCca3: correct.cca3 };
  },
  smallestPop(pool, locale) {
    const four = sample(pool.filter((c) => c.population > 0), 4);
    if (four.length < 4) return null;
    const correct = four.reduce((a, b) => (b.population < a.population ? b : a));
    if (four.filter((c) => c.population === correct.population).length > 1) return null;
    const { options, correctIndex } = build(four.map((c) => countryName(c, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.smallestPop"), options, correctIndex, factCca3: correct.cca3 };
  },
  mostNeighbours(pool, locale) {
    const four = sample(pool.filter((c) => c.borders.length > 0), 4);
    if (four.length < 4) return null;
    const correct = four.reduce((a, b) => (landNeighbourCount(b) > landNeighbourCount(a) ? b : a));
    if (four.filter((c) => landNeighbourCount(c) === landNeighbourCount(correct)).length > 1) return null;
    const { options, correctIndex } = build(four.map((c) => countryName(c, locale)), countryName(correct, locale));
    return { text: translate(locale, "gn.q.mostNeighbours"), options, correctIndex, factCca3: correct.cca3 };
  },
  island(pool, locale) {
    const islands = pool.filter((c) => c.borders.length === 0 && !c.landlocked);
    const mainland = pool.filter((c) => c.borders.length > 0);
    if (!islands.length || mainland.length < 3) return null;
    const correct = pickOne(islands);
    const distract = sample(mainland, 3);
    const { options, correctIndex } = build(
      [correct, ...distract].map((c) => countryName(c, locale)),
      countryName(correct, locale)
    );
    return { text: translate(locale, "gn.q.island"), options, correctIndex, factCca3: correct.cca3 };
  },
  southern(pool, locale) {
    const south = pool.filter((c) => c.latlng && c.latlng[0] < 0);
    const north = pool.filter((c) => c.latlng && c.latlng[0] > 0 && !crossesEquator(c));
    if (!south.length || north.length < 3) return null;
    const correct = pickOne(south);
    const distract = sample(north, 3);
    const { options, correctIndex } = build(
      [correct, ...distract].map((c) => countryName(c, locale)),
      countryName(correct, locale)
    );
    return { text: translate(locale, "gn.q.southern"), options, correctIndex, factCca3: correct.cca3 };
  },
  borderCount(pool, locale) {
    const c = pickOne(pool.filter((x) => x.borders.length >= 1 && !hasDisputedNeighbourCount(x)));
    if (!c) return null;
    const real = landNeighbourCount(c);
    const opts = new Set<number>([real]);
    let guard = 0;
    while (opts.size < 4 && guard++ < 40) {
      const d = real + pickOne([-3, -2, -1, 1, 2, 3, 4]);
      if (d >= 1) opts.add(d);
    }
    if (opts.size < 4) return null;
    const correct = String(real);
    const { options, correctIndex } = build([...opts].map(String), correct);
    return { text: translate(locale, "gn.q.borderCount", { c: countryName(c, locale) }), options, correctIndex, factCca3: c.cca3 };
  },
  // Curated "did you know" fact question — the answer is a country.
  factTrivia(pool, locale, maxFactTier) {
    const poolSet = new Set(pool.map((c) => c.cca3));
    const candidates = FACT_QUESTIONS.filter((fq) => fq.tier <= maxFactTier && poolSet.has(fq.cca3) && getCountryByCca3(fq.cca3));
    if (!candidates.length) return null;
    const fq = pickOne(candidates);
    const answer = getCountryByCca3(fq.cca3)!;
    const distract = sample(pool.filter((c) => c.cca3 !== answer.cca3), 3);
    if (distract.length < 3) return null;
    const correct = countryName(answer, locale);
    const { options, correctIndex } = build([correct, ...distract.map((c) => countryName(c, locale))], correct);
    return { text: locale === "de" ? fq.q.de : fq.q.en, options, correctIndex, factCca3: answer.cca3 };
  },
};

export const GN_BUILDER_COUNT = Object.keys(builders).length;

function allowedBuilders(round: number): string[] {
  if (round < 3) return ["capital", "continent", "largestArea", "smallestArea", "factTrivia"];
  if (round < 6)
    return ["capital", "continent", "currency", "countryByCapital", "largestArea", "largestPop", "highestDensity", "smallestArea", "smallestPop", "island", "factTrivia"];
  if (round < 10)
    return ["capital", "countryByCapital", "currency", "language", "largestArea", "largestPop", "highestDensity", "largestGdp", "northernmost", "smallestArea", "smallestPop", "neighbor", "landlocked", "island", "southern", "mostNeighbours", "borderCount", "factTrivia"];
  // Late game leans on the trickier builders.
  return ["countryByCapital", "currency", "language", "neighbor", "landlocked", "capital", "smallestPop", "southern", "mostNeighbours", "borderCount", "highestDensity", "largestGdp", "northernmost", "factTrivia"];
}

export function generateQuestion(round: number, locale: Locale, seen: ReadonlySet<string> = new Set()): GnQuestion {
  // The more questions you clear, the harder and more obscure the countries get.
  const maxTier = Math.min(4, 1 + Math.floor(round / 2));
  // From the mid-game on, also drop the easiest countries so it stays challenging.
  const minTier = round >= 12 ? 3 : round >= 8 ? 2 : 1;
  let pool = COUNTRIES.filter((c) => c.difficulty <= maxTier && c.difficulty >= minTier);
  if (pool.length < 8) pool = COUNTRIES.filter((c) => c.difficulty <= maxTier);
  const points = 100 + round * 50;
  const maxFactTier: 1 | 2 | 3 = round < 3 ? 1 : round < 8 ? 2 : 3;
  const names = allowedBuilders(round);
  for (let i = 0; i < 30; i++) {
    const q = builders[pickOne(names)](pool, locale, maxFactTier);
    if (q && !seen.has(q.text)) return { ...q, points };
  }
  // Fallback: capital from the whole world.
  const q = builders.capital(COUNTRIES, locale, maxFactTier)!;
  return { ...q, points };
}

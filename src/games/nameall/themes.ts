import type { Country, Difficulty, Locale } from "@/lib/types";
import { COUNTRIES, getCountryByCca3, countryName } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { sample, shuffle } from "@/lib/utils";
import { inSubregion, regionLabel } from "@/lib/regions";
import { hasDisputedNeighbourCount, landNeighbourCount } from "@/games/round-utils";

export interface Theme {
  id: string;
  title: string;
  targets: string[]; // cca3 codes that match
}

const HUB_COUNTRIES = ["DEU", "BRA", "CHN", "RUS", "FRA", "TUR", "ZAF", "SAU", "THA", "POL", "IND", "IRN", "COD", "AUT", "ARG", "HUN"];

/** National official status only. The dataset also lists regional and widely spoken languages. */
const LANGUAGE_GROUPS: { id: string; en: string; de: string; codes: string[] }[] = [
  { id: "portuguese", en: "Portuguese", de: "Portugiesisch", codes: ["AGO", "BRA", "CPV", "GNB", "GNQ", "MOZ", "PRT", "STP", "TLS"] },
  { id: "german", en: "German", de: "Deutsch", codes: ["AUT", "BEL", "CHE", "DEU", "LIE", "LUX"] },
  { id: "italian", en: "Italian", de: "Italienisch", codes: ["CHE", "ITA", "SMR", "VAT"] },
];

/**
 * Subregions whose membership is a matter of taste: sources place Poland, Croatia or
 * Cameroon differently, so a player would lose points for a defensible answer.
 */
const CONTESTED_SUBREGIONS = new Set([
  "Eastern Europe", "Central Europe", "Southeast Europe", "Southern Europe", "Western Europe", "Middle Africa", "Eastern Africa", "Western Asia",
]);

function t(locale: Locale, en: string, de: string): string {
  return locale === "de" ? de : en;
}

/** Build a pool of themes whose answer set size fits the difficulty, then sample `count`.
 *  `mode` matters: country-name letter themes are trivial in choice mode (you just
 *  read the first letter off the chips), so they're typing-only. */
export function generateThemes(difficulty: Difficulty, locale: Locale, count: number, mode: "choice" | "type" = "choice", random: () => number = Math.random): Theme[] {
  // Difficulty limits the size of a complete answer set, never its truth.
  // A valid neighbour/language answer must not disappear because it is obscure.
  const pool = COUNTRIES;
  const poolSet = new Set(pool.map((c) => c.cca3));
  const maxTargets = difficulty === "hard" ? 14 : difficulty === "medium" ? 12 : 8;
  const minTargets = 4;
  const inPool = (codes: string[]) => codes.filter((c) => poolSet.has(c));

  const candidates: Theme[] = [];
  const add = (id: string, title: string, targets: string[]) => {
    const t = inPool(targets);
    if (t.length < minTargets || t.length > maxTargets) return;
    // Below hard, most answers must be countries the level is about. The set itself stays complete.
    const familiar = t.filter((code) => (getCountryByCca3(code)?.difficulty ?? 4) <= 2).length;
    if (difficulty !== "hard" && familiar < t.length * 0.55) return;
    candidates.push({ id, title, targets: t });
  };

  // Starts-with-letter only makes sense when you have to *recall* names (typing).
  // In click/choice mode you'd just read the first letter off the chips, so skip it.
  if (mode === "type") {
    const byLetter = new Map<string, string[]>();
    for (const c of pool) {
      const L = countryName(c, locale).charAt(0).toUpperCase();
      if (!/[A-ZÄÖÜ]/.test(L)) continue;
      byLetter.set(L, [...(byLetter.get(L) ?? []), c.cca3]);
    }
    for (const [L, codes] of byLetter) {
      add(`letter-${L}`, t(locale, `Countries starting with “${L}”`, `Länder mit „${L}“`), codes);
    }
  }

  // Capital starting with a letter — works in BOTH modes (the capital isn't shown
  // on the chips, so you must actually know it).
  {
    const byCapLetter = new Map<string, string[]>();
    for (const c of pool) {
      if (!c.capital) continue;
      const L = capitalLabel(c, locale).charAt(0).toUpperCase();
      if (!/[A-ZÄÖÜ]/.test(L)) continue;
      byCapLetter.set(L, [...(byCapLetter.get(L) ?? []), c.cca3]);
    }
    for (const [L, codes] of byCapLetter) {
      add(`capletter-${L}`, t(locale, `Countries whose capital starts with “${L}”`, `Länder, deren Hauptstadt mit „${L}“ beginnt`), codes);
    }
  }

  // Subregions.
  const bySub = new Map<string, string[]>();
  for (const c of pool) {
    if (!c.subregion || CONTESTED_SUBREGIONS.has(c.subregion)) continue;
    bySub.set(c.subregion, [...(bySub.get(c.subregion) ?? []), c.cca3]);
  }
  for (const [sub, codes] of bySub) {
    add(`sub-${sub}`, t(locale, `Countries ${inSubregion(sub, "en")}`, `Länder ${inSubregion(sub, "de")}`), codes);
  }

  // Landlocked by region.
  const regions = Array.from(new Set(pool.map((c) => c.region).filter(Boolean)));
  for (const r of regions) {
    const codes = pool.filter((c) => c.region === r && c.landlocked).map((c) => c.cca3);
    add(`landlocked-${r}`, t(locale, `Landlocked countries in ${r}`, `Binnenländer in ${regionLabel(r, locale)}`), codes);
  }

  // Complete intersections make fresh sets without inventing hand-picked
  // exceptions. Difficulty limits answer-set size, not geographic correctness.
  for (const r of regions) {
    // Counting borders from memory is expert knowledge.
    for (const borderCount of difficulty === "hard" ? [1, 2, 3, 4, 5] : []) {
      const matches = pool.filter((c) => c.region === r && landNeighbourCount(c) === borderCount);
      if (matches.some(hasDisputedNeighbourCount)) continue;
      add(`neighbour-count-${r}-${borderCount}`,
        t(locale, `Countries in ${r} with exactly ${borderCount} land neighbour${borderCount === 1 ? "" : "s"}`,
          `Länder in ${regionLabel(r, locale)} mit genau ${borderCount === 1 ? "einem" : borderCount} Landnachbarn`),
        matches.map((c) => c.cca3));
    }
    add(`no-borders-${r}`, t(locale, `Countries in ${r} with no land borders`, `Länder in ${regionLabel(r, locale)} ohne Landgrenzen`),
      pool.filter((c) => c.region === r && c.borders.length === 0 && !c.landlocked).map((c) => c.cca3));
  }

  // Borders a hub country.
  for (const hub of HUB_COUNTRIES) {
    const country = getCountryByCca3(hub);
    if (!country) continue;
    add(
      `borders-${hub}`,
      t(locale, `Countries bordering ${countryName(country, "en")}`, `Nachbarländer von ${countryName(country, "de")}`),
      country.borders
    );
  }

  // Official language.
  for (const { id, en, de, codes } of LANGUAGE_GROUPS) {
    add(`lang-${id}`, t(locale, `Countries where ${en} is a national official language`, `Länder mit ${de} als nationaler Amtssprache`), codes);
  }

  // Superlatives use the full playable country universe (including microstates).
  const ranked = (key: (c: Country) => number, n: number) =>
    [...COUNTRIES].filter((c) => key(c) > 0).sort((a, b) => key(b) - key(a)).slice(0, n).map((c) => c.cca3);
  const top = difficulty === "easy" ? 5 : 10;
  const big = ranked((c) => c.area, top);
  candidates.push({ id: "largest", title: t(locale, `The ${top} largest countries by area`, `Die ${top} größten Länder nach Fläche`), targets: big });
  const populous = ranked((c) => c.population, top);
  candidates.push({ id: "populous", title: t(locale, `The ${top} most populous countries`, `Die ${top} bevölkerungsreichsten Länder`), targets: populous });
  const richest = ranked((c) => c.gdp ?? 0, top);
  candidates.push({ id: "gdp", title: t(locale, `The ${top} largest economies (GDP)`, `Die ${top} größten Volkswirtschaften (BIP)`), targets: richest });
  const dense = ranked((c) => (c.area > 0 ? c.population / c.area : 0), top);
  candidates.push({ id: "dense", title: t(locale, `The ${top} most densely populated countries`, `Die ${top} am dichtesten besiedelten Länder`), targets: dense });
  // A threshold avoids arbitrarily excluding countries tied for tenth place.
  add("mostborders", t(locale, "Countries with 8+ land borders", "Länder mit mindestens 8 Landgrenzen"), pool.filter((c) => landNeighbourCount(c) >= 8).map((c) => c.cca3));

  // Name-pattern & attribute themes.
  const stans = pool.filter((c) => /stan$/i.test(countryName(c, "en"))).map((c) => c.cca3);
  add("stans", t(locale, "Countries ending in “-stan”", "Länder, die auf „-stan“ enden"), stans);

  const euro = pool.filter((c) => c.currencies.includes("Euro")).map((c) => c.cca3);
  add("euro", t(locale, "Countries that use the Euro", "Länder, die den Euro nutzen"), euro);

  const over100m = pool.filter((c) => c.population >= 100_000_000).map((c) => c.cca3);
  add("over100m", t(locale, "Countries with over 100 million people", "Länder mit über 100 Mio. Einwohnern"), over100m);

  const micro = pool.filter((c) => c.area > 0 && c.area < 1000).map((c) => c.cca3);
  add("micro", t(locale, "Microstates (under 1,000 km²)", "Zwergstaaten (unter 1.000 km²)"), micro);

  // Harder knowledge themes — well suited to choice mode too (you must *know* them).
  if (difficulty !== "easy") {
    const smallest = [...COUNTRIES]
      .filter((c) => c.area > 0)
      .sort((a, b) => a.area - b.area)
      .slice(0, 10)
      .map((c) => c.cca3);
    if (smallest.length >= minTargets)
      candidates.push({ id: "smallest", title: t(locale, "The 10 smallest countries by area", "Die 10 kleinsten Länder nach Fläche"), targets: smallest });

    // Island / no-land-border nations.
    const islands = pool.filter((c) => c.borders.length === 0 && !c.landlocked).map((c) => c.cca3);
    add("islands", t(locale, "Countries with no land borders", "Länder ohne Landgrenze"), islands);

    // Most neighbours.
    const mostNb = pool.filter((c) => landNeighbourCount(c) >= 6).map((c) => c.cca3);
    add("manyNeighbours", t(locale, "Countries with 6+ neighbours", "Länder mit 6+ Nachbarn"), mostNb);
  }

  // Complete geographic groups, rather than a few hand-picked example answers.
  const geographyGroups: { id: string; en: string; de: string; codes: string[] }[] = [
    { id: "baltic-sea", en: "Countries with a Baltic Sea coast", de: "Länder mit Ostseeküste", codes: ["DNK", "EST", "FIN", "DEU", "LVA", "LTU", "POL", "RUS", "SWE"] },
    { id: "black-sea", en: "Countries with a Black Sea coast", de: "Länder mit Schwarzmeerküste", codes: ["BGR", "GEO", "ROU", "RUS", "TUR", "UKR"] },
    { id: "caspian-sea", en: "Countries bordering the Caspian Sea", de: "Anrainerstaaten des Kaspischen Meeres", codes: ["AZE", "IRN", "KAZ", "RUS", "TKM"] },
    { id: "adriatic-sea", en: "Countries with an Adriatic Sea coast", de: "Länder mit Adriaküste", codes: ["ALB", "BIH", "HRV", "ITA", "MNE", "SVN"] },
    { id: "red-sea", en: "Countries with a Red Sea coast (including its gulfs)", de: "Länder am Roten Meer (einschließlich seiner Golfe)", codes: ["DJI", "EGY", "ERI", "ISR", "JOR", "SAU", "SDN", "YEM"] },
    { id: "persian-gulf", en: "Countries with a Persian Gulf coast", de: "Länder mit Küste am Persischen Golf", codes: ["BHR", "IRN", "IRQ", "KWT", "OMN", "QAT", "SAU", "ARE"] },
    { id: "andes", en: "Countries crossed by the Andes", de: "Länder, durch die sich die Anden ziehen", codes: ["ARG", "BOL", "CHL", "COL", "ECU", "PER", "VEN"] },
    { id: "central-america", en: "The seven countries of Central America", de: "Die sieben Staaten Mittelamerikas", codes: ["BLZ", "CRI", "SLV", "GTM", "HND", "NIC", "PAN"] },
    { id: "caribbean-islands", en: "Sovereign island states in the Caribbean region", de: "Souveräne Inselstaaten der Karibikregion", codes: ["ATG", "BHS", "BRB", "CUB", "DMA", "DOM", "GRD", "HTI", "JAM", "KNA", "LCA", "VCT", "TTO"] },
    { id: "north-africa-med", en: "African countries with a Mediterranean coast", de: "Afrikanische Länder mit Mittelmeerküste", codes: ["DZA", "EGY", "LBY", "MAR", "TUN"] },
    { id: "south-america-pacific", en: "South American countries with a Pacific coast", de: "Südamerikanische Länder mit Pazifikküste", codes: ["CHL", "COL", "ECU", "PER"] },
  ];
  for (const group of geographyGroups) add(`geo-${group.id}`, t(locale, group.en, group.de), group.codes);

  // Unique by target signature, then sample.
  const seen = new Set<string>();
  const unique = shuffle(candidates, random).filter((th) => {
    const sig = [...th.targets].sort().join(",");
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });

  return sample(unique, Math.min(count, unique.length), random);
}

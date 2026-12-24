import type { Country, Locale } from "@/lib/types";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { formatMetric, metricValue, type Metric } from "@/games/higher-lower/pairs";
import { landNeighbourCount } from "@/games/round-utils";
import { currencyLabel } from "@/lib/currency";
import { languageLabel, officialLanguages } from "@/lib/languages";
import { inSubregion, regionLabel } from "@/lib/regions";
import { RANKINGS, themeRegion } from "./themes";

const ranks = new Map<Metric, Country[]>();
function rank(country: Country, metric: Metric, ascending = false): number {
  let list = ranks.get(metric);
  if (!list) {
    list = COUNTRIES.filter((entry) => metricValue(entry, metric) > 0).sort((a, b) => metricValue(b, metric) - metricValue(a, metric));
    ranks.set(metric, list);
  }
  const place = list.indexOf(country);
  return ascending ? list.length - place : place + 1;
}

const people = (country: Country, locale: Locale) => `${formatMetric(country.population, "population", locale)} ${locale === "de" ? "Einwohner" : "people"}`;
const neighbours = (country: Country, locale: Locale) => {
  const n = landNeighbourCount(country);
  return n === 0 ? (locale === "de" ? "keine Landgrenze" : "no land border") : locale === "de" ? `${n} ${n === 1 ? "Landnachbar" : "Landnachbarn"}` : `${n} land ${n === 1 ? "neighbour" : "neighbours"}`;
};
const whereabouts = (country: Country, locale: Locale) => (country.subregion ? inSubregion(country.subregion, locale) : `in ${regionLabel(country.region, locale)}`);

/** What the set is about, said for one country: "Hauptstadt Bern", "Platz 2, 9,98 Mio. km²". Nothing where it would only repeat the title. */
export function themeNote(id: string, country: Country, locale: Locale): string | null {
  const de = locale === "de", ranking = RANKINGS[id];
  if (ranking) {
    const value = metricValue(country, ranking.metric);
    if (value <= 0) return de ? "keine Angabe" : "no figure";
    return `${de ? "Platz" : "no."} ${rank(country, ranking.metric, ranking.ascending)}, ${formatMetric(value, ranking.metric, locale)}`;
  }
  if (id.startsWith("capletter-")) return country.capital ? `${de ? "Hauptstadt" : "capital"} ${capitalLabel(country, locale)}` : de ? "keine offizielle Hauptstadt" : "no official capital";
  if (id === "over100m") return people(country, locale);
  if (id === "micro") return formatMetric(country.area, "area", locale);
  if (id === "mostborders" || id === "manyNeighbours") return neighbours(country, locale);
  return null;
}

const COAST: Record<string, { de: string; en: string }> = {
  "geo-baltic-sea": { de: "keine Ostseeküste", en: "no Baltic coast" },
  "geo-black-sea": { de: "keine Schwarzmeerküste", en: "no Black Sea coast" },
  "geo-caspian-sea": { de: "nicht am Kaspischen Meer", en: "not on the Caspian Sea" },
  "geo-adriatic-sea": { de: "keine Adriaküste", en: "no Adriatic coast" },
  "geo-red-sea": { de: "nicht am Roten Meer", en: "not on the Red Sea" },
  "geo-persian-gulf": { de: "nicht am Persischen Golf", en: "not on the Persian Gulf" },
  "geo-andes": { de: "nicht in den Anden", en: "not in the Andes" },
  "geo-north-africa-med": { de: "keine Mittelmeerküste", en: "no Mediterranean coast" },
  "geo-south-america-pacific": { de: "keine Pazifikküste", en: "no Pacific coast" },
  "geo-danube": { de: "nicht an der Donau", en: "not on the Danube" },
  "geo-rhine": { de: "nicht am Rhein", en: "not on the Rhine" },
  "geo-mekong": { de: "nicht am Mekong", en: "not on the Mekong" },
  "geo-alps": { de: "kein Alpenstaat", en: "not an Alpine country" },
  "geo-nordic": { de: "kein nordisches Land", en: "not a Nordic country" },
  "geo-g7": { de: "nicht in der G7", en: "not in the G7" },
};

/** Why a country does not belong to the set, in a few words that follow its name: "Norwegen: keine Ostseeküste". */
export function whyNot(id: string, country: Country, locale: Locale): string {
  const de = locale === "de", region = themeRegion(id);
  const note = themeNote(id, country, locale);
  if (note) return note;
  if (region && country.region !== region) return `in ${regionLabel(country.region, locale)}`;
  if (id.startsWith("letter-")) return de ? `beginnt mit „${countryName(country, locale).charAt(0).toUpperCase()}“` : `starts with “${countryName(country, locale).charAt(0).toUpperCase()}”`;
  if (id === "stans") return de ? "ohne „-stan“ am Ende" : "does not end in “-stan”";
  if (id.startsWith("landlocked-")) return de ? "mit Küste" : "has a coast";
  if (id.startsWith("neighbour-count-")) return neighbours(country, locale);
  if (id.startsWith("no-borders-") || id === "islands") {
    const next = country.borders.map((code) => getCountryByCca3(code)).find(Boolean);
    return next ? `${de ? "Landnachbar" : "borders"} ${countryName(next, locale)}` : whereabouts(country, locale);
  }
  if (id.startsWith("borders-")) return id === `borders-${country.cca3}` ? (de ? "das Land selbst" : "the country itself") : de ? "kein Nachbarland" : "not a neighbour";
  if (id.startsWith("lang-")) {
    const languages = officialLanguages(country).slice(0, 2).map((name) => languageLabel(name, locale)).join(", ");
    return `${de ? "landesweit" : "nationally"} ${languages}`;
  }
  if (id === "euro") return country.currencies[0] ? `${de ? "Währung" : "currency"} ${currencyLabel(country.currencies[0], locale)}` : de ? "kein Euro" : "no euro";
  if (id === "geo-equator") {
    const north = (country.latlng?.[0] ?? 1) > 0;
    return de ? (north ? "ganz auf der Nordhalbkugel" : "ganz auf der Südhalbkugel") : north ? "all north of the equator" : "all south of the equator";
  }
  if (id === "geo-caribbean-islands" && country.subregion === "Caribbean") return de ? "keine eigenständige Karibikinsel" : "not an island state";
  const coast = COAST[id];
  // On the wrong continent, the continent says more than the missing coast.
  if (coast && !((id.endsWith("med") && country.region !== "Africa") || (id.endsWith("pacific") && country.subregion !== "South America"))) return de ? coast.de : coast.en;
  return whereabouts(country, locale);
}

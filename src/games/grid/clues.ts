import { countryName, getCountryByCca3 } from "@/data/countries";
import { currencyLabel } from "@/lib/currency";
import { languageLabel, officialLanguages } from "@/lib/languages";
import { inSubregion, regionLabel, subregionName } from "@/lib/regions";
import type { Country, Locale } from "@/lib/types";
import type { GridConstraint } from "./generator";

export type ClueIcon = "globe" | "map" | "coast" | "inland" | "north" | "south" | "people" | "area" | "links" | "speech" | "money";

export interface ClueParts {
  icon?: ClueIcon;
  /** Instead of an icon. */
  flag?: string;
  /** Large; soft hyphens say where a long word may break. */
  main: string;
  sub?: string;
  /** The small line comes first: "grenzt an / Frankreich". */
  subFirst?: boolean;
}

/** Where long words may break in a narrow box; browsers without a German dictionary would cut them anywhere. */
const BREAKS = new Map([
  "Afgha-nistan Argen-tinien Aserbai-dschan Austra-lien Bangla-desch Deutsch-land Domini-kanische Frank-reich Grena-dinen Griechen-land Herze-gowina Indo-nesien Kambo-dscha Kasach-stan",
  "Kirgi-sistan König-reich Liechten-stein Mada-gaskar Marshall-inseln Maure-tanien Mikro-nesien Monte-negro Neu-seeland Nieder-lande Nord-maze-donien Philip-pinen Sey-chellen Tadschi-kistan",
  "Tsche-chien Turk-menistan Usbe-kistan Vatikan-stadt Verei-nigte Verei-nigtes Zentral-afrika-nische Äqua-torial-guinea Öster-reich",
  "Azer-baijan Bangla-desh Equa-torial Grena-dines Herze-govina Kazakh-stan Kyrgyz-stan Luxem-bourg Mada-gascar Mauri-tania Micro-nesia Mozam-bique Nether-lands Philip-pines Sey-chelles Switzer-land Tajiki-stan Uzbeki-stan",
  "Portu-giesisch Franzö-sisch Portu-guese Süd-amerika Nord-afrika West-afrika Ost-afrika West-europa Ost-europa",
].join(" ").split(" ").map((word) => [word.replaceAll("-", ""), word.replaceAll("-", "\u00ad")]));
/** A name with soft hyphens in its long words. For the eye only, never for labels. */
export const breakable = (text: string) => text.replace(/[\p{L}]{8,}/gu, (word) => BREAKS.get(word) ?? word);

const CFA: Record<string, [string, string]> = { "West African CFA franc": ["west\u00adafrikanisch", "West African"], "Central African CFA franc": ["zentral\u00adafrikanisch", "Central African"] };

/** A clue for a small box on the board: never more than a few short words. */
export function clueParts({ kind, value }: GridConstraint, locale: Locale): ClueParts {
  const de = locale === "de";
  switch (kind) {
    case "region": return { icon: "globe", main: regionLabel(value, locale) };
    case "subregion": return { icon: "map", main: breakable(subregionName(value, locale)) };
    case "border": {
      const country = getCountryByCca3(value)!;
      return { flag: country.flag, main: breakable(countryName(country, locale)), sub: de ? "grenzt an" : "borders", subFirst: true };
    }
    case "coast": return value === "landlocked" ? { icon: "inland", main: de ? "Binnen\u00adstaat" : "Land\u00adlocked" } : { icon: "coast", main: de ? "Küsten\u00adstaat" : "On the coast" };
    case "hemisphere": return value === "north" ? { icon: "north", main: de ? "Nord\u00adhalbkugel" : "Northern Hemi\u00adsphere" } : { icon: "south", main: de ? "Süd\u00adhalbkugel" : "Southern Hemi\u00adsphere" };
    case "population": return {
      icon: "people", sub: de ? "Einwohner" : "people",
      main: value === "small" ? (de ? "unter 10 Mio." : "under 10m") : value === "large" ? (de ? "ab 50 Mio." : "over 50m") : de ? "10–50 Mio." : "10–50m",
    };
    case "area": return {
      icon: "area", sub: "km²",
      main: value === "small" ? (de ? "unter 100 Tsd." : "under 100k") : value === "large" ? (de ? "ab 500 Tsd." : "over 500k") : de ? "100–500 Tsd." : "100–500k",
    };
    case "borders": return { icon: "links", sub: de ? "Nachbar\u00adländer" : "neigh\u00adbours", main: value === "few" ? "0–2" : value === "many" ? (de ? "ab 5" : "5 or more") : "3–4" };
    case "language": return { icon: "speech", sub: de ? "Amts\u00adsprache" : "official language", main: breakable(languageLabel(value, locale)) };
    case "currency": return CFA[value]
      ? { icon: "money", main: de ? "CFA-Franc" : "CFA franc", sub: CFA[value][de ? 0 : 1] }
      : { icon: "money", main: value === "United States dollar" ? (de ? "US-Dollar" : "US dollar") : currencyLabel(value, locale), sub: de ? "Währung" : "currency" };
  }
}

/** The same clue in full words, for screen readers and the result list. */
export function clueLabel(constraint: GridConstraint, locale: Locale): string {
  const de = locale === "de", { main, sub } = clueParts(constraint, locale), text = main.replaceAll("\u00ad", ""), small = sub?.replaceAll("\u00ad", "");
  switch (constraint.kind) {
    case "border": return `${small} ${text}`;
    case "area": return {
      small: de ? "unter 100.000 km²" : "under 100,000 km²", medium: de ? "100.000 bis 500.000 km²" : "100,000 to 500,000 km²", large: de ? "ab 500.000 km²" : "500,000 km² or more",
    }[constraint.value] ?? text;
    case "language": return de ? `Amtssprache ${text}` : `official language ${text}`;
    case "currency": return CFA[constraint.value] ? `${text} (${small})` : de ? `Währung ${text}` : `currency ${text}`;
    default: return small ? `${text} ${small}` : text;
  }
}

/** What is true instead when a clue does not fit. */
export function clueFact(country: Country, { kind, value }: GridConstraint, locale: Locale): string {
  const de = locale === "de", number = (n: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
  switch (kind) {
    case "region": return `in ${regionLabel(country.region, locale)}`;
    case "subregion": return inSubregion(country.subregion, locale);
    case "border": return de ? `keine Grenze zu ${countryName(getCountryByCca3(value)!, locale)}` : `no border with ${countryName(getCountryByCca3(value)!, locale)}`;
    case "coast": return country.landlocked ? (de ? "keine Küste" : "no coast") : de ? "mit Küste" : "has a coast";
    case "hemisphere": return (country.latlng?.[0] ?? 0) >= 0 ? (de ? "auf der Nordhalbkugel" : "in the Northern Hemisphere") : de ? "auf der Südhalbkugel" : "in the Southern Hemisphere";
    case "population": {
      const million = country.population / 1e6, text = number(million, million < 1 ? 2 : million < 100 ? 1 : 0);
      return de ? `${text} Mio. Einwohner` : `${text} million people`;
    }
    case "area": return `${number(country.area)} km²`;
    case "borders": {
      const count = country.borders.length;
      return de ? (count ? `${count} ${count === 1 ? "Nachbarland" : "Nachbarländer"}` : "kein Nachbarland") : count ? `${count} ${count === 1 ? "neighbour" : "neighbours"}` : "no neighbours";
    }
    case "language": {
      const list = officialLanguages(country).slice(0, 3).map((name) => languageLabel(name, locale));
      return de ? `${list.length > 1 ? "Amtssprachen" : "Amtssprache"} ${list.join(", ")}` : `official ${list.length > 1 ? "languages" : "language"} ${list.join(", ")}`;
    }
    case "currency": return `${de ? "Währung" : "currency"} ${currencyLabel(country.currencies[0] ?? "", locale)}`;
  }
}

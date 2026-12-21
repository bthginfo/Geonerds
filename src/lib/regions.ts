import type { Locale } from "./types";

const SUBREGIONS_DE: Record<string, string> = {
  "Northern Africa": "Nordafrika", "Sub-Saharan Africa": "Subsahara-Afrika",
  "Eastern Africa": "Ostafrika", "Middle Africa": "Zentralafrika", "Southern Africa": "Südliches Afrika", "Western Africa": "Westafrika",
  "Northern America": "Nordamerika", "Central America": "Mittelamerika", "South America": "Südamerika", Caribbean: "der Karibik",
  "Central Asia": "Zentralasien", "Eastern Asia": "Ostasien", "South-Eastern Asia": "Südostasien", "Southern Asia": "Südasien", "Western Asia": "Westasien",
  "Eastern Europe": "Osteuropa", "Northern Europe": "Nordeuropa", "Southern Europe": "Südeuropa", "Western Europe": "Westeuropa",
  "Central Europe": "Mitteleuropa", "Southeast Europe": "Südosteuropa", "North America": "Nordamerika",
  "Australia and New Zealand": "Australien und Neuseeland", Melanesia: "Melanesien", Micronesia: "Mikronesien", Polynesia: "Polynesien",
};

export function subregionLabel(value: string, locale: Locale): string {
  return locale === "de" ? SUBREGIONS_DE[value] ?? value : value;
}

/** Standalone label, without the article the sentence form carries ("Karibik", not "der Karibik"). */
export function subregionName(value: string, locale: Locale): string {
  return subregionLabel(value, locale).replace(/^der /, "");
}

/** "in …" with the article German needs: "in der Karibik", "im südlichen Afrika". */
export function inSubregion(value: string, locale: Locale): string {
  if (locale !== "de") return value === "Caribbean" ? "in the Caribbean" : `in ${value}`;
  if (value === "Caribbean") return "in der Karibik";
  if (value === "Southern Africa") return "im südlichen Afrika";
  return `in ${subregionLabel(value, locale)}`;
}

const REGIONS_DE: Record<string, string> = {
  Africa: "Afrika", Americas: "Amerika", Asia: "Asien", Europe: "Europa", Oceania: "Ozeanien", Antarctic: "Antarktis",
};

export function regionLabel(value: string, locale: Locale): string {
  return locale === "de" ? REGIONS_DE[value] ?? value : value;
}

import { getCountryByCca3 } from "@/data/countries";
import { currencyLabel } from "@/lib/currency";
import { languageLabel } from "@/lib/languages";
import { inSubregion } from "@/lib/regions";
import type { Country, Locale } from "@/lib/types";
import type { RarePrompt } from "./generator";

export interface Reason { key: string; vars: Record<string, string | number> }

/** The countries "Borders X" prompts name, the way they follow "mit". */
const WITH_DE: Record<string, string> = { TUR: "der Türkei", COD: "der Demokratischen Republik Kongo" };
const WITH_EN: Record<string, string> = { COD: "DR Congo" };

/** The country a "Borders X" prompt names. */
export function namedCountry(prompt: RarePrompt): string | null {
  return prompt.id.startsWith("borders-") ? prompt.id.slice("borders-".length) : null;
}

/**
 * Why a country does not fit, in one short sentence without its name (German
 * names would need articles and plural verbs). Null for population and area:
 * there the number itself says it.
 */
export function whyNot(prompt: RarePrompt, country: Country, locale: Locale): Reason | null {
  const named = namedCountry(prompt);
  if (named) {
    const other = getCountryByCca3(named);
    if (named === country.cca3) return { key: "rarefinds.why.itself", vars: {} };
    return { key: "rarefinds.why.border", vars: { other: locale === "de" ? WITH_DE[named] ?? other?.name.de ?? named : WITH_EN[named] ?? other?.name.en ?? named } };
  }
  if (prompt.id.startsWith("lang-") && country.languages.length) {
    const languages = country.languages.slice(0, 3).map((name) => languageLabel(name, locale));
    return { key: languages.length === 1 ? "rarefinds.why.language" : "rarefinds.why.languages", vars: { list: new Intl.ListFormat(locale, { type: "conjunction" }).format(languages) } };
  }
  if (prompt.id.startsWith("cur-")) {
    // The country data has no entry for Micronesia, which pays with the US dollar.
    const unit = currencyLabel(country.currencies[0] ?? "United States dollar", locale);
    // "Dollar" and "franc" exist many times over.
    const same = [...prompt.certain].some((code) => getCountryByCca3(code)?.currencies.some((name) => currencyLabel(name, locale) === unit));
    return { key: same ? "rarefinds.why.sameUnit" : "rarefinds.why.currency", vars: { unit: same && locale === "en" ? unit.toLowerCase() : unit } };
  }
  if (prompt.id === "equator") return { key: "rarefinds.why.equator", vars: {} };
  if (prompt.id.startsWith("landlocked") && !country.landlocked) return { key: "rarefinds.why.coast", vars: {} };
  const neighbours = country.borders.length;
  const wantsNone = prompt.id === "no-land-borders" || (prompt.id === "oceania-no-land-borders" && country.region === "Oceania");
  if (wantsNone || prompt.id === "one-neighbour") {
    return { key: neighbours === 0 ? "rarefinds.why.noNeighbour" : neighbours === 1 ? "rarefinds.why.oneNeighbour" : "rarefinds.why.neighbours", vars: { n: neighbours } };
  }
  if (prompt.id.startsWith("sub-") || prompt.id.startsWith("landlocked-") || prompt.id.startsWith("oceania")) {
    return { key: "rarefinds.why.region", vars: { place: inSubregion(country.subregion, locale) } };
  }
  return null;
}

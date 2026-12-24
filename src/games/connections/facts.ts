import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { currencyLabel } from "@/lib/currency";
import { languageLabel, officialLanguages } from "@/lib/languages";
import { inSubregion } from "@/lib/regions";
import type { Country, Locale } from "@/lib/types";
import { evidenceLabel, type ConnectionRelation, type ConnectionStep } from "./generator";

/** Currencies used by more than one country. */
const SHARED = new Set(COUNTRIES.flatMap((country) => country.currencies).filter((entry, index, all) => all.indexOf(entry) !== index));

const joined = (names: string[], locale: Locale) => new Intl.ListFormat(locale, { type: "conjunction" }).format(names);

const borderNames = (country: Country, locale: Locale, except?: Country) =>
  country.borders.flatMap((code) => { const entry = getCountryByCca3(code); return entry && entry !== except ? [countryName(entry, locale)] : []; });

export function questionText(step: ConnectionStep, locale: Locale): string {
  const de = locale === "de";
  if (step.relation === "border") return de ? "Wer teilt eine Landgrenze?" : "Who shares a land border?";
  if (step.relation === "language") return de ? "Wer teilt eine Amtssprache?" : "Who shares an official language?";
  if (step.relation === "currency") return de ? "Wer zahlt mit derselben Währung?" : "Who uses the same currency?";
  // Names the region: which countries count as Central Europe is not a matter of guessing.
  return de ? `Wer liegt auch ${inSubregion(step.evidence, locale)}?` : `Who is also ${inSubregion(step.evidence, locale)}?`;
}

/** Up to three more countries with the same trait, the best known first. */
function alsoIn(step: ConnectionStep, locale: Locale): string {
  const has = (country: Country) => (step.relation === "language" ? officialLanguages(country).includes(step.evidence) : step.relation === "currency" ? country.currencies.includes(step.evidence) : country.subregion === step.evidence);
  const others = COUNTRIES.filter((country) => country.independent && country !== step.anchor && country !== step.answer && has(country)).sort((a, b) => a.difficulty - b.difficulty || b.population - a.population).slice(0, 3);
  if (!others.length) return "";
  const names = joined(others.map((country) => countryName(country, locale)), locale);
  return locale === "de" ? ` Ebenso: ${names}.` : ` Likewise: ${names}.`;
}

/** Why the link holds. */
export function linkFact(step: ConnectionStep, locale: Locale): string {
  const de = locale === "de", a = countryName(step.anchor, locale), value = evidenceLabel(step.relation, step.evidence, locale);
  if (step.relation === "border") {
    const others = borderNames(step.answer, locale, step.anchor);
    if (!others.length) return de ? `${a} ist der einzige Nachbar.` : `${a} is its only neighbour.`;
    return de ? `Eine gemeinsame Grenze. Weitere Nachbarn: ${joined(others, locale)}.` : `They share a border. Other neighbours: ${joined(others, locale)}.`;
  }
  const also = alsoIn(step, locale);
  if (step.relation === "language") return de ? `Gemeinsame Amtssprache: ${value}.${also}` : `They share an official language: ${value}.${also}`;
  if (step.relation === "currency") return de ? `Beide zahlen mit derselben Währung: ${value}.${also}` : `Both use the same currency: ${value}.${also}`;
  return de ? `Beide liegen ${inSubregion(step.evidence, locale)}.${also}` : `Both are ${inSubregion(step.evidence, locale)}.${also}`;
}

/** What is true for a wrong option instead. */
export function mismatchFact(country: Country, relation: ConnectionRelation, locale: Locale): string {
  const de = locale === "de", name = countryName(country, locale);
  if (relation === "border") {
    const names = borderNames(country, locale);
    if (!names.length) return de ? `${name} hat keine Landgrenze.` : `${name} has no land border.`;
    const some = names.slice(0, 4), more = names.length - some.length;
    return de ? `${name} grenzt an ${more ? `${some.join(", ")} und ${more} weitere` : joined(some, locale)}.` : `${name} borders ${more ? `${some.join(", ")} and ${more} more` : joined(some, locale)}.`;
  }
  if (relation === "language") {
    const names = officialLanguages(country).slice(0, 4).map((entry) => languageLabel(entry, locale));
    return de ? `${name}: ${joined(names, locale)}.` : `${name}: ${joined(names, locale)}.`;
  }
  if (relation === "currency") {
    const shared = country.currencies.filter((entry) => SHARED.has(entry)).slice(0, 2);
    if (shared.length) return de ? `${name}: ${joined(shared.map((entry) => evidenceLabel("currency", entry, locale)), locale)}.` : `${name}: ${joined(shared, locale)}.`;
    // "Canada: dollar" would read like a match with the United States.
    const own = country.currencies[0];
    return de ? `${name} hat eine eigene Währung${own ? ` (${currencyLabel(own, locale)})` : ""}.` : `${name} has its own currency${own ? ` (${own})` : ""}.`;
  }
  return de ? `${name} liegt ${inSubregion(country.subregion, locale)}.` : `${name} is ${inSubregion(country.subregion, locale)}.`;
}

/** What makes the answer fit, for the result list. */
export function linkSubject(step: ConnectionStep, locale: Locale): string {
  const de = locale === "de", value = evidenceLabel(step.relation, step.evidence, locale);
  if (step.relation === "border") return de ? `Nachbar von ${countryName(step.anchor, locale)}` : `neighbour of ${countryName(step.anchor, locale)}`;
  if (step.relation === "language") return de ? `Amtssprache ${value}` : `official language ${value}`;
  if (step.relation === "currency") return de ? `Währung ${value}` : `currency ${value}`;
  return de ? `liegt ${inSubregion(step.evidence, locale)}` : `is ${inSubregion(step.evidence, locale)}`;
}

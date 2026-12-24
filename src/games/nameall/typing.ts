import { COUNTRIES } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { matchAnswer, normalize } from "@/lib/fuzzy";

let index: { code: string; names: string[] }[] | null = null;
const names = () => (index ??= COUNTRIES.map((country) => ({ code: country.cca3, names: countryAccepted(country).map(normalize) })));

/**
 * The country whose name has just been typed in full, so that nobody has to
 * press Enter fourteen times. Waits while a longer name could still follow ("Niger", "Nigeria").
 */
export function completedName(typed: string): string | null {
  const key = normalize(typed);
  if (key.length < 3) return null;
  const exact = names().filter((entry) => entry.names.includes(key));
  if (exact.length !== 1) return null;
  return names().some((entry) => entry !== exact[0] && entry.names.some((name) => name.startsWith(key))) ? null : exact[0].code;
}

/** What a submitted text means: a country (one of `wanted` first), nearly one of them, or nothing known. */
export function readName(typed: string, wanted: readonly string[]): { code: string } | { near: true } | null {
  const order = [...COUNTRIES].sort((a, b) => Number(wanted.includes(b.cca3)) - Number(wanted.includes(a.cca3)));
  let near = false;
  for (const country of order) {
    const { status } = matchAnswer(typed, countryAccepted(country));
    if (status === "correct") return { code: country.cca3 };
    if (status === "near" && wanted.includes(country.cca3)) near = true;
  }
  return near ? { near: true } : null;
}

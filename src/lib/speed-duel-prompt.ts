import flags from "@/data/duel-flags.json";
import outlines from "@/data/country-outlines.json";
import world from "../../public/geo/countries-110m.json";
import { capitalLabel } from "@/games/aliases";
import { questionCountry, type DuelPrompt, type DuelQuestion } from "@/games/speed-duel/engine";
import { globePaths } from "@/games/speed-duel/globe-paths";
import { parseCountries, type CountryFeature } from "@/lib/geo";

let features: CountryFeature[] | null = null;

/** What a live player sees of an open question: pictures and text, never a country code. Server only. */
export function promptFor(question: DuelQuestion): DuelPrompt {
  const country = questionCountry(question.answer);
  if (question.kind === "flag") return { flag: `data:image/webp;base64,${(flags as Record<string, string>)[country.flag.toLowerCase()]}` };
  if (question.kind === "capital") return { capital: { en: capitalLabel(country, "en"), de: capitalLabel(country, "de") } };
  if (question.kind === "outline") return { outline: (outlines.countries as Record<string, { d: string }>)[question.answer].d };
  features ??= parseCountries(world as never);
  return { map: globePaths(features, country.ccn3, country.area)! };
}

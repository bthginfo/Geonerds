"use client";

import { useEffect, useMemo, useState } from "react";
import outlines from "@/data/country-outlines.json";
import { FlagImage } from "@/components/flag-image";
import { capitalLabel } from "@/games/aliases";
import { useT } from "@/i18n/I18nProvider";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { questionCountry, type DuelQuestion } from "./engine";
import { GLOBE_SIZE as SIZE, globePaths, type GlobePaths } from "./globe-paths";

const OUTLINES = outlines.countries as Record<string, { d: string }>;

/** GeoBot and recordings: the browser draws the globe from its own map file. */
function LocalGlobe({ code, label }: { code: string; label: string }) {
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  useEffect(() => { let on = true; void loadCountries("110m").then((list) => { if (on) setFeatures(list); }).catch(() => undefined); return () => { on = false; }; }, []);
  const paths = useMemo(() => { const { ccn3, area } = questionCountry(code); return features && globePaths(features, ccn3, area); }, [features, code]);
  return <Globe paths={paths} label={label} />;
}

function Globe({ paths, label }: { paths: GlobePaths | null; label: string }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full" role="img" aria-label={label}>
      <defs>
        <radialGradient id="duel-sea" cx="38%" cy="32%"><stop offset="0" stopColor="#8fd8fb" /><stop offset="1" stopColor="#1f6fb3" /></radialGradient>
        <radialGradient id="duel-shade" cx="38%" cy="32%" r="72%"><stop offset=".55" stopColor="#04182c" stopOpacity="0" /><stop offset="1" stopColor="#04182c" stopOpacity=".5" /></radialGradient>
        <clipPath id="duel-disc"><circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 2} /></clipPath>
      </defs>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 2} fill="url(#duel-sea)" />
      {paths && <g clipPath="url(#duel-disc)">
        <path d={paths.grid} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth=".6" />
        <path d={paths.rest} fill="#5dbb7b" stroke="#eafff1" strokeWidth=".6" strokeLinejoin="round" />
        <path d={paths.target} fill="#ff8a1f" stroke="#7a2e00" strokeWidth="1.2" strokeLinejoin="round" />
      </g>}
      <circle cx={SIZE / 2} cy={SIZE / 2} r={SIZE / 2 - 2} fill="url(#duel-shade)" />
    </svg>
  );
}

function Outline({ d, label }: { d: string; label: string }) {
  return (
    <svg viewBox="0 0 280 280" className="h-full" role="img" aria-label={label}>
      <path d={d} transform="translate(0 7)" className="fill-emerald-900 dark:fill-emerald-950" />
      <path d={d} className="fill-emerald-500 stroke-white dark:fill-emerald-400 dark:stroke-emerald-100" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
function Capital({ name }: { name: string }) {
  return <p className={cn("max-w-full hyphens-auto break-words px-2 text-center font-display font-bold leading-none", name.length > 16 ? "text-4xl lg:text-6xl" : "text-5xl lg:text-7xl")}>{name}</p>;
}

export function QuestionVisual({ question }: { question: DuelQuestion }) {
  const { t, locale } = useT();
  const { prompt, kind, answer } = question;
  // Live questions arrive as finished pictures; see speed-duel-prompt.ts.
  // eslint-disable-next-line @next/next/no-img-element
  if (prompt?.flag) return <div className="flex h-full items-center justify-center"><img src={prompt.flag} alt={t("speedduel.altFlag")} draggable={false} className="max-h-[86%] max-w-[90%] rounded-md shadow-md ring-1 ring-black/10" /></div>;
  if (prompt?.map) return <Globe paths={prompt.map} label={t("speedduel.altMap")} />;
  if (prompt?.outline) return <Outline d={prompt.outline} label={t("speedduel.altOutline")} />;
  if (prompt?.capital) return <Capital name={prompt.capital[locale]} />;
  if (!answer) return null;
  const country = questionCountry(answer);
  if (kind === "flag") return <div className="flex h-full items-center justify-center"><FlagImage code={country.flag} alt={t("speedduel.altFlag")} className="h-[86%] max-w-[90%] rounded-md shadow-md" /></div>;
  if (kind === "map") return <LocalGlobe code={answer} label={t("speedduel.altMap")} />;
  if (kind === "outline") return <Outline d={OUTLINES[answer]?.d} label={t("speedduel.altOutline")} />;
  return <Capital name={capitalLabel(country, locale)} />;
}

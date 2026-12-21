"use client";

import { useEffect, useMemo, useState } from "react";
import { geoCentroid, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import outlines from "@/data/country-outlines.json";
import { FlagImage } from "@/components/flag-image";
import { capitalLabel } from "@/games/aliases";
import { useT } from "@/i18n/I18nProvider";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { questionCountry, type DuelQuestion } from "./engine";

const OUTLINES = outlines.countries as Record<string, { d: string }>;
const SIZE = 150;
const GRATICULE = geoGraticule10();

function Globe({ code, label }: { code: string; label: string }) {
  const country = questionCountry(code);
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  useEffect(() => { let on = true; void loadCountries("110m").then((list) => { if (on) setFeatures(list); }).catch(() => undefined); return () => { on = false; }; }, []);
  const paths = useMemo(() => {
    const target = features?.find((f) => String(f.id) === country.ccn3);
    if (!features || !target) return null;
    const [lon, lat] = geoCentroid(target as GeoJSON.Feature);
    const zoom = Math.min(2.7, Math.max(1.05, 1900 / Math.sqrt(country.area)));
    const path = geoPath(geoOrthographic().rotate([-lon, -lat * 0.9]).scale((SIZE / 2 - 2) * zoom).translate([SIZE / 2, SIZE / 2]).clipAngle(90));
    return {
      grid: path(GRATICULE) ?? "", target: path(target as GeoJSON.Feature) ?? "",
      rest: path({ type: "FeatureCollection", features: features.filter((f) => f !== target) } as GeoJSON.FeatureCollection) ?? "",
    };
  }, [features, country]);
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

export function QuestionVisual({ question }: { question: DuelQuestion }) {
  const { t, locale } = useT();
  const country = questionCountry(question.answer);
  if (question.kind === "flag") return <div className="flex h-full items-center justify-center"><FlagImage code={country.flag} alt={t("speedduel.altFlag")} className="h-[86%] max-w-[90%] rounded-md shadow-md" /></div>;
  if (question.kind === "map") return <Globe code={question.answer} label={t("speedduel.altMap")} />;
  if (question.kind === "outline") return (
    <svg viewBox="0 0 280 280" className="h-full" role="img" aria-label={t("speedduel.altOutline")}>
      <path d={OUTLINES[question.answer]?.d} transform="translate(0 7)" className="fill-emerald-900 dark:fill-emerald-950" />
      <path d={OUTLINES[question.answer]?.d} className="fill-emerald-500 stroke-white dark:fill-emerald-400 dark:stroke-emerald-100" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
  return <p className="break-words px-2 text-center text-3xl font-black leading-tight tracking-tight sm:text-4xl">{capitalLabel(country, locale)}</p>;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { geoAzimuthalEqualArea, geoPath } from "d3-geo";
import { Check, X } from "lucide-react";
import { getCountryByCca3, getCountryByCcn3 } from "@/data/countries";
import { featuresByCcn3, loadCountries, type CountryFeature } from "@/lib/geo";
import { CountrySilhouette } from "@/components/map/country-silhouette";
import { cn } from "@/lib/utils";
import { anchorOf } from "./maps";

const W = 340;
const H = 168;
export const LETTERS = ["A", "B", "C", "D"];

/** Map cut-out around a country with one lettered marker per answer. */
export function LocatorMap({ country, options, revealed, correct, picked, hidden, label }: {
  country: string; options: string[]; revealed: boolean; correct: number; picked: number | null; hidden: number[]; label: string;
}) {
  const [features, setFeatures] = useState<CountryFeature[]>([]);
  useEffect(() => {
    let active = true;
    loadCountries("50m").then((list) => { if (active) setFeatures(list); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const { shapes, markers, centre } = useMemo(() => {
    const points = [country, ...options].map(anchorOf);
    const projection = geoAzimuthalEqualArea().rotate([-points[0][0], -points[0][1]]).clipAngle(85)
      .fitExtent([[24, 20], [W - 24, H - 20]], { type: "MultiPoint", coordinates: points });
    projection.clipExtent([[-20, -20], [W + 20, H + 20]]);
    const path = geoPath(projection);
    return {
      shapes: features.filter((f) => String(f.id) !== "010").map((f, i) => ({ key: i, own: f.id != null && getCountryByCcn3(f.id)?.cca3 === country, d: path(f as unknown as GeoJSON.Feature) })).filter((s) => s.d),
      markers: points.slice(1).map((p) => projection(p)!),
      centre: projection(points[0])!,
    };
  }, [features, country, options]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block max-h-[190px] w-full rounded-xl bg-[var(--map-sea)]">
      {shapes.map((s) => (
        <path key={s.key} d={s.d!} strokeWidth="0.8" className={cn("stroke-[var(--map-border)]", s.own ? "fill-primary" : "fill-[var(--map-land)]")} />
      ))}
      <circle cx={centre[0]} cy={centre[1]} r="4" strokeWidth="1.5" className="fill-primary stroke-white dark:stroke-slate-950" />
      {markers.map(([x, y], i) => {
        const right = revealed && i === correct, wrong = revealed && i === picked && i !== correct;
        return (
          <g key={options[i]} opacity={hidden.includes(i) || (revealed && !right && !wrong) ? 0.35 : 1}>
            <circle cx={x} cy={y} r="11.5" strokeWidth="2" className={cn("stroke-white dark:stroke-slate-950", right ? "fill-success" : wrong ? "fill-danger" : "fill-slate-900 dark:fill-white")} />
            {right || wrong
              ? <g transform={`translate(${x - 7} ${y - 7})`} className="text-white dark:text-slate-950">{right ? <Check width="14" height="14" strokeWidth="3.5" /> : <X width="14" height="14" strokeWidth="3.5" />}</g>
              : <text x={x} y={y + 4.5} textAnchor="middle" className="fill-white text-[13px] font-extrabold dark:fill-slate-950">{LETTERS[i]}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function OutlineTile({ cca3, label, bright = false }: { cca3: string; label: string; bright?: boolean }) {
  const [feature, setFeature] = useState<CountryFeature | null>(null);
  useEffect(() => {
    let active = true;
    featuresByCcn3("50m").then((map) => { if (active) setFeature(map.get(getCountryByCca3(cca3)?.ccn3 ?? "") ?? null); }).catch(() => undefined);
    return () => { active = false; };
  }, [cca3]);
  return <div className="mx-auto h-16 w-[104px]">{feature && <CountrySilhouette feature={feature} label={label} className={bright ? "text-white dark:text-slate-950" : "text-foreground/60"} fillClassName={bright ? "fill-white dark:fill-slate-950" : "fill-foreground/80"} />}</div>;
}

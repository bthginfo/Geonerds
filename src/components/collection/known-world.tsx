"use client";

import { useEffect, useMemo, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { COUNTRIES } from "@/data/countries";
import { dexStateOf } from "@/lib/dex-state";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { useDex } from "@/store/dex";

const BY_CCN3 = new Map(COUNTRIES.filter((country) => country.ccn3).map((country) => [String(country.ccn3), country.cca3]));
const FILL = { locked: "map-land", discovered: "fill-[var(--dex-discovered)]", researched: "fill-[var(--dex-researched)]", unlocked: "fill-[var(--dex-unlocked)]", mastered: "fill-[var(--dex-mastered)]" };

/** A small, still picture of the collection map. */
export function KnownWorld({ className }: { className?: string }) {
  const hits = useDex((store) => store.hits);
  const [features, setFeatures] = useState<CountryFeature[]>([]);
  useEffect(() => {
    let active = true;
    loadCountries("110m").then((loaded) => { if (active) setFeatures(loaded.filter((feature) => String(feature.id) !== "010")); }).catch(() => { /* The card works without the picture. */ });
    return () => { active = false; };
  }, []);
  const paths = useMemo(() => {
    if (!features.length) return [];
    const path = geoPath(geoNaturalEarth1().fitExtent([[6, 6], [594, 294]], { type: "FeatureCollection", features: features as unknown as GeoJSON.Feature[] }));
    return features.map((feature, index) => ({ key: `${feature.id ?? "x"}-${index}`, cca3: BY_CCN3.get(String(feature.id)), d: path(feature as unknown as GeoJSON.Feature) ?? "" }));
  }, [features]);
  return (
    <svg viewBox="0 0 600 300" className={className} aria-hidden>
      {paths.map(({ key, cca3, d }) => <path key={key} d={d} className={`map-border ${FILL[dexStateOf(cca3 ? hits[cca3] : undefined)]}`} strokeWidth={0.5} />)}
    </svg>
  );
}

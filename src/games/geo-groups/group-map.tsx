"use client";

import { useEffect, useMemo, useState } from "react";
import { geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import { motion, useReducedMotion } from "framer-motion";
import { getCountryByCca3 } from "@/data/countries";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";

const W = 240;
const H = 150;
/** The strip fades out on this side, below the names. */
const LEFT = 78;
/** Never closer than about 2,500 km from edge to edge, so that the place stays recognisable. */
const MAX_SCALE = 600;

type Placed = Country & { latlng: [number, number] };

/** Middle of a set of longitudes; a group spread around the globe gets the usual world map. */
function middleLongitude(countries: Placed[]): number {
  let x = 0, y = 0;
  for (const { latlng } of countries) {
    x += Math.cos((latlng[1] * Math.PI) / 180);
    y += Math.sin((latlng[1] * Math.PI) / 180);
  }
  return Math.hypot(x, y) / countries.length < 0.5 ? 11 : (Math.atan2(y, x) * 180) / Math.PI;
}

/** Four points around a country's centre, about as far out as its size. */
function around({ latlng: [lat, lng], area }: Placed): GeoJSON.Position[] {
  const reach = Math.min(11, Math.sqrt(area / Math.PI) / 111);
  const wide = reach / Math.max(0.35, Math.cos((lat * Math.PI) / 180));
  return [[lng, Math.min(80, lat + reach)], [lng, Math.max(-60, lat - reach)], [lng - wide, lat], [lng + wide, lat]];
}

function project(countries: Placed[]): GeoProjection {
  const projection = geoNaturalEarth1().rotate([-middleLongitude(countries), 0]);
  projection.fitExtent([[LEFT, 24], [W - 24, H - 24]], { type: "MultiPoint", coordinates: countries.flatMap(around) });
  if (projection.scale() > MAX_SCALE) {
    const centre: [number, number] = [(LEFT + W - 24) / 2, H / 2];
    const middle = projection.invert?.(centre);
    if (middle) {
      projection.scale(MAX_SCALE).translate([0, 0]);
      const at = projection(middle)!;
      projection.translate([centre[0] - at[0], centre[1] - at[1]]);
    }
  }
  return projection.clipExtent([[-2, -2], [W + 2, H + 2]]);
}

function draw(features: readonly CountryFeature[], countries: Placed[]) {
  const projection = project(countries);
  const path = geoPath(projection).digits(1);
  // Without Antarctica, which would only be a bar along the lower edge.
  const land = features.map((feature) => (feature.id === "010" ? "" : path(feature.geometry) ?? "")).join("");
  const hits = countries.map((country) => {
    const feature = features.find((entry) => entry.id === country.ccn3);
    const at = projection([country.latlng[1], country.latlng[0]]);
    const small = !feature || path.area(feature.geometry) < 22;
    return { code: country.cca3, d: feature ? path(feature.geometry) ?? "" : "", dot: small && at ? at : null };
  });
  return { land, hits };
}

/** Fetches the small world early, so that the first strip is drawn at once. */
export function preloadGroupMap() {
  void loadCountries("110m").catch(() => undefined);
}

/** The part of the world a group lies in, with its countries lit up one after another. */
export function GroupMap({ codes, hitClass, className }: { codes: readonly string[]; hitClass: string; className?: string }) {
  const reduced = useReducedMotion();
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  useEffect(() => {
    let active = true;
    loadCountries("110m").then((list) => { if (active) setFeatures(list); }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const key = codes.join(",");
  const drawn = useMemo(() => {
    if (!features) return null;
    const countries = key.split(",").map((code) => getCountryByCca3(code)).filter((country): country is Placed => Boolean(country?.latlng));
    return countries.length ? draw(features, countries) : null;
  }, [features, key]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden className={cn("block", className)}>
      {drawn && (
        <>
          <path d={drawn.land} className="fill-current opacity-[.13]" />
          {drawn.hits.map((hit, index) => (
            <motion.g key={hit.code} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.15 + index * 0.14 }} className={hitClass}>
              {hit.d && <path d={hit.d} />}
              {hit.dot && <circle cx={hit.dot[0]} cy={hit.dot[1]} r={3.6} />}
            </motion.g>
          ))}
        </>
      )}
    </svg>
  );
}

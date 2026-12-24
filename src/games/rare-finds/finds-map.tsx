"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoGraticule, geoNaturalEarth1, geoPath } from "d3-geo";
import { motion, useReducedMotion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { MAP_H as H, MAP_W as W, fitView, useMapZoom, type Bounds, type MapFrame, type View } from "@/components/map/viewport";
import { countryName, getCountryByCca3 } from "@/data/countries";
import RATIOS from "@/data/flag-ratios.json";
import { useT } from "@/i18n/I18nProvider";
import { featuresByCcn3, loadCountries, type CountryFeature } from "@/lib/geo";
import { largestPolygonGeometry } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { namedCountry } from "./explain";
import type { RarePrompt } from "./generator";

/** The less known a country, the more ink: one hue in four steps, for the map, its legend and the tray. */
export const RARITY_FILL = [
  "fill-[oklch(0.86_0.075_315)] dark:fill-[oklch(0.53_0.09_315)]",
  "fill-[oklch(0.75_0.135_315)] dark:fill-[oklch(0.63_0.15_315)]",
  "fill-[oklch(0.58_0.2_315)] dark:fill-[oklch(0.75_0.16_315)]",
  "fill-[oklch(0.4_0.18_315)] dark:fill-[oklch(0.89_0.1_315)]",
];
export const RARITY_CHIP = [
  "bg-[oklch(0.86_0.075_315)] text-[oklch(0.28_0.1_315)] dark:bg-[oklch(0.4_0.08_315)] dark:text-white",
  "bg-[oklch(0.75_0.135_315)] text-[oklch(0.22_0.09_315)] dark:bg-[oklch(0.48_0.14_315)] dark:text-white",
  "bg-[oklch(0.54_0.2_315)] text-white dark:bg-[oklch(0.75_0.16_315)] dark:text-[oklch(0.2_0.05_315)]",
  "bg-[oklch(0.4_0.18_315)] text-white dark:bg-[oklch(0.89_0.1_315)] dark:text-[oklch(0.2_0.05_315)]",
];
const SWATCH = ["bg-[oklch(0.86_0.075_315)] dark:bg-[oklch(0.53_0.09_315)]", "bg-[oklch(0.75_0.135_315)] dark:bg-[oklch(0.63_0.15_315)]", "bg-[oklch(0.58_0.2_315)] dark:bg-[oklch(0.75_0.16_315)]", "bg-[oklch(0.4_0.18_315)] dark:bg-[oklch(0.89_0.1_315)]"];

const WHOLE: Bounds = [[6, 14], [W - 6, H - 14]];
/** Height of the flag pin on the pick. */
const PIN_PX = 46;
/** The rounded edge of the dock lies over this much of the map on phones. */
const DOCK_PX = 20;
/** Countries narrower than this on screen get a dot. */
const DOT_BELOW_PX = 9;

/** The world is needed right away, so it loads with the game. */
export function preloadFindsMap() {
  void loadCountries("50m").catch(() => undefined);
}

/**
 * The map behind a prompt. While the player thinks it only shows the part of
 * the world in question; after the answer every country that fits takes colour,
 * spreading out from the one that was named.
 */
export function FindsMap({ prompt, revealed, pick, valid, examples }: {
  prompt: RarePrompt;
  revealed: boolean;
  /** The country named, once it is locked in. */
  pick: string | null;
  valid: boolean;
  /** Countries that would have fitted too, shown with small flags. */
  examples: readonly string[];
}) {
  const { t, locale } = useT();
  const reduced = useReducedMotion();
  const [data, setData] = useState<{ land: CountryFeature[]; byCcn3: Map<string, CountryFeature> } | null>(null);
  const [told, setTold] = useState<{ prompt: string; cca3: string } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const { view, frame, touchedRef, moveTo, zoomBy } = useMapZoom(svgRef, { initialScale: 1 });

  useEffect(() => {
    let active = true;
    // The lookup knows that some codes occur twice: Australia shares its own with a few reefs.
    Promise.all([loadCountries("50m"), featuresByCcn3("50m")]).then(([list, byCcn3]) => { if (active) setData({ land: list.filter((feature) => String(feature.id) !== "010"), byCcn3 }); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  // The islands of Oceania lie on both sides of the date line.
  const middle = prompt.id.startsWith("oceania") ? 170 : 11;
  const world = useMemo(() => {
    if (!data) return null;
    const projection = geoNaturalEarth1().rotate([-middle, 0]).fitExtent([[4, 4], [W - 4, H - 4]], { type: "MultiPoint", coordinates: [[middle - 179.9, 0], [middle + 179.9, 0], [middle, 83.6], [middle, -56]] });
    const path = geoPath(projection).digits(2);
    return {
      projection, path,
      base: data.land.map((feature) => path(feature.geometry) ?? "").join(""),
      lines: path(geoGraticule().step([30, 30])()) ?? "",
    };
  }, [data, middle]);

  const named = namedCountry(prompt);
  const places = useMemo(() => {
    const list = new Map<string, { d: string; bounds: Bounds | null; at: [number, number]; tier: number; flag: string }>();
    if (!world || !data) return list;
    for (const cca3 of new Set([...prompt.accepted, ...(named ? [named] : []), ...(pick ? [pick] : [])])) {
      const country = getCountryByCca3(cca3);
      const feature = country?.ccn3 ? data.byCcn3.get(String(country.ccn3)) : undefined;
      const at = country?.latlng ? world.projection([country.latlng[1], country.latlng[0]]) : null;
      if (!country || !at) continue;
      // The main landmass: French Guiana must not pull the view of France across the ocean.
      const main = feature && (largestPolygonGeometry(feature.geometry) ?? feature.geometry);
      list.set(cca3, { d: feature ? world.path(feature.geometry) ?? "" : "", bounds: main ? world.path.bounds(main) as Bounds : null, at, tier: country.difficulty, flag: country.flag });
    }
    return list;
  }, [world, data, prompt, named, pick]);

  const fit = useMemo<View | null>(() => {
    if (!world || !frame) return null;
    const around = (codes: string[]): Bounds => {
      const boxes = codes.flatMap((cca3) => { const place = places.get(cca3); return place ? [place.bounds ?? [place.at, place.at] as Bounds] : []; });
      if (!boxes.length) return WHOLE;
      const box: Bounds = [
        [Math.min(...boxes.map((b) => b[0][0])), Math.min(...boxes.map((b) => b[0][1]))],
        [Math.max(...boxes.map((b) => b[1][0])), Math.max(...boxes.map((b) => b[1][1]))],
      ];
      return box[1][0] - box[0][0] > W * 0.6 ? WHOLE : box;
    };
    // The flag of the pick stands above its place and needs room there.
    const top = pick ? PIN_PX / frame.unit : 0;
    const bottom = pick ? DOCK_PX / frame.unit : 0;
    const usable = { ...frame, box: [[frame.box[0][0], frame.box[0][1] + top], [frame.box[1][0], frame.box[1][1] - bottom]] as Bounds };
    const show = (box: Bounds) => { const next = fitView(box, usable, { padding: box === WHOLE ? 1 : 0.86, maxK: 24 }); return { ...next, y: next.y + (top - bottom) / 2 }; };
    const area = [...prompt.certain, ...(named ? [named] : [])];
    const near = show(around(area));
    if (!pick) return near;
    const all = show(around([...area, pick]));
    // A miss on the other side of the world would shrink the countries that fit to specks.
    return !prompt.accepted.has(pick) && near.k > all.k * 1.7 ? near : all;
  }, [world, frame, places, prompt, named, pick]);

  // A new prompt, a new pick or another map size: fit again, unless the player has chosen a view since.
  const placed = useRef("");
  const key = `${prompt.id}|${pick ?? ""}`;
  useEffect(() => {
    if (!fit || (placed.current === key && touchedRef.current)) return;
    moveTo(fit, placed.current !== "");
    placed.current = key;
  }, [key, fit, touchedRef, moveTo]);

  const toldCode = revealed && told?.prompt === prompt.id ? told.cca3 : null;
  // At the edge of the map the flag of the pick leans inwards; its tip stays on the place.
  const lean = useMemo(() => {
    const at = pick ? places.get(pick)?.at : undefined;
    if (!at || !fit || !frame) return 0;
    const x = (at[0] * fit.k + fit.x - frame.box[0][0]) * frame.unit, width = (frame.box[1][0] - frame.box[0][0]) * frame.unit;
    return Math.round(Math.max(-19, Math.min(19, Math.max(27, Math.min(width - 27, x)) - x)));
  }, [pick, places, fit, frame]);
  // Zooming in by hand makes room for more names; half steps keep them from jumping about.
  const step = fit ? Math.round(Math.log2(view.k / fit.k) * 2) / 2 : 0;
  // Small flags for the examples and for the country just tapped, moved apart where places are
  // crowded, then the names of all countries that are wide enough for theirs.
  const { flags, names } = useMemo(() => {
    if (!revealed || !fit || !frame) return { flags: [], names: [] };
    const scale = fit.k * 2 ** step * frame.unit;
    const spot = (cca3: string) => { const at = places.get(cca3)?.at; return at && { cca3, x: at[0] * scale, y: at[1] * scale }; };
    const own = pick ? spot(pick) : undefined;
    const codes = [...new Set([...examples, ...(toldCode ? [toldCode] : [])])].filter((cca3) => cca3 !== pick);
    const taken: Box[] = own ? [{ x: own.x + lean, y: own.y - 22, w: 48, h: 48 }] : [];
    // What is on screen is only known for the fitted view.
    const flags = spreadFlags(codes.flatMap((cca3) => spot(cca3) ?? []), taken, step === 0 ? onScreen(fit, frame) : null);
    taken.push(...flags.map(({ cca3, dx, dy }) => { const at = spot(cca3)!; return { x: at.x + dx, y: at.y + dy, ...FLAG_BOX }; }));
    const names = [...prompt.accepted].flatMap((cca3) => {
      const at = spot(cca3), bounds = places.get(cca3)?.bounds, country = getCountryByCca3(cca3);
      if (!at || !bounds || !country || cca3 === toldCode) return [];
      const name = countryName(country, locale);
      const width = (bounds[1][0] - bounds[0][0]) * scale, height = (bounds[1][1] - bounds[0][1]) * scale;
      // Centred on the country, or below its dot or the foot of its flag.
      const dy = codes.includes(cca3) || Math.max(width, height) < 24 ? 14 : 0;
      const box: Box = { x: at.x, y: at.y + dy, w: name.length * 6.6 + 4, h: 14 };
      // Closer in there is room for every name.
      if ((step < 1.5 && (box.w > width || height < 18)) || !isFree(box, taken)) return [];
      taken.push(box);
      return [{ cca3, name, dy }];
    });
    return { flags, names };
  }, [revealed, fit, step, frame, places, prompt, examples, toldCode, pick, lean, locale]);

  // The scale moves to a corner without flags.
  const corner = useMemo(() => {
    if (!fit || !frame) return "left-3 top-3";
    const scale = fit.k * frame.unit, area = onScreen(fit, frame);
    const spots = examples.flatMap((cca3) => { const at = cca3 !== pick && places.get(cca3)?.at; return at ? [{ cca3, x: at[0] * scale, y: at[1] * scale }] : []; });
    const own = pick ? places.get(pick)?.at : undefined;
    const pin: Box[] = own ? [{ x: own[0] * scale + lean, y: own[1] * scale - 22, w: 48, h: 48 }] : [];
    const taken = [...pin, ...spreadFlags(spots, pin, area).map(({ dx, dy }, index) => ({ x: spots[index].x + dx, y: spots[index].y + dy, ...FLAG_BOX }))];
    const [x0, x1] = [area.x0 + 12 + LEGEND.w / 2, area.x1 - 12 - LEGEND.w / 2], [y0, y1] = [area.y0 + 12 + LEGEND.h / 2, area.y1 - 12 - LEGEND.h / 2];
    return ([["left-3 top-3", x0, y0], ["right-3 top-3", x1, y0], ["left-3 bottom-8", x0, y1]] as const).find(([, x, y]) => isFree({ x, y, ...LEGEND }, taken))?.[0] ?? "left-3 top-3";
  }, [fit, frame, places, examples, pick, lean]);

  const px = (frame?.unit ?? 1) * view.k;
  const origin = (pick && places.get(pick)?.at) || [W / 2, H / 2];
  const fits = revealed ? [...prompt.accepted].flatMap((cca3) => { const place = places.get(cca3); return place ? [{ cca3, ...place }] : []; }) : [];
  const delayOf = (at: [number, number]) => 0.12 + Math.min(0.7, Math.hypot(at[0] - origin[0], at[1] - origin[1]) / 700);
  const picked = pick ? places.get(pick) : undefined;
  const namedPlace = named ? places.get(named) : undefined;
  const allNames = revealed ? new Intl.ListFormat(locale, { type: "conjunction" }).format([...prompt.accepted].map((cca3) => countryName(getCountryByCca3(cca3)!, locale)).sort((a, b) => a.localeCompare(b, locale))) : "";
  const toldCountry = toldCode ? getCountryByCca3(toldCode) : undefined;
  const toldAt = toldCode ? places.get(toldCode)?.at : undefined;
  const toldY = toldAt && frame ? (toldAt[1] * view.k + view.y - frame.box[0][1]) * frame.unit : 0;
  const toldFlag = flags.find(({ cca3 }) => cca3 === toldCode);
  const mapPx = frame ? (frame.box[1][1] - frame.box[0][1]) * frame.unit : 0;
  // Below its place, above it when its flag stands there or the dock begins.
  const toldDy = toldFlag && toldFlag.dy >= 0 ? -9 : toldY + 30 > mapPx - DOCK_PX ? (toldFlag ? toldFlag.dy - 17 : -PIN_PX - 6) : 19;
  const tell = (cca3: string) => setTold({ prompt: prompt.id, cca3 });

  return (
    <div className="map-sea absolute inset-0">
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={revealed ? t("rarefinds.mapFits", { list: allNames }) : t("rarefinds.map")} className="absolute inset-0 h-full w-full select-none" style={{ touchAction: "none" }}>
        <rect width={W} height={H} className="fill-transparent" />
        {world && (
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            <path d={world.lines} className="map-line" strokeWidth=".8" vectorEffect="non-scaling-stroke" />
            <path d={world.base} className="map-land map-border" strokeWidth=".7" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {namedPlace && <path d={namedPlace.d} className="fill-foreground/25 stroke-foreground/40" strokeWidth=".8" vectorEffect="non-scaling-stroke" />}
            {fits.map(({ cca3, d, at, tier, bounds }) => {
              const size = bounds ? Math.max(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) * px : 0;
              return (
                <motion.g
                  key={`${prompt.id}-${cca3}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: delayOf(at) }}
                  data-cca3={cca3} className={cn("cursor-pointer", RARITY_FILL[tier - 1])} onClick={() => tell(cca3)}
                >
                  <path d={d} className="map-border" strokeWidth=".9" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  {size < DOT_BELOW_PX && <circle cx={at[0]} cy={at[1]} r={5.5 / px} className="stroke-white dark:stroke-[oklch(0.2_0.05_250)]" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
                </motion.g>
              );
            })}
            {prompt.id === "equator" && <path d={world.path({ type: "LineString", coordinates: [[middle - 179.9, 0], [middle, 0], [middle + 179.9, 0]] }) ?? ""} fill="none" className="stroke-primary" strokeWidth="2" strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />}
            {names.map(({ cca3, name, dy }) => {
              const { at } = places.get(cca3)!;
              return (
                <motion.g key={`n-${prompt.id}-${cca3}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delayOf(at) + 0.35 }} className="pointer-events-none">
                  <text transform={`translate(${at[0]} ${at[1]}) scale(${1 / px})`} y={dy + 4} textAnchor="middle" lang={locale} className="fill-foreground stroke-card text-[12px] font-semibold" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke">{name}</text>
                </motion.g>
              );
            })}
            {flags.map(({ cca3, dx, dy }) => {
              const place = places.get(cca3)!;
              return (
                <motion.g key={`e-${prompt.id}-${cca3}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: cca3 === toldCode ? 0 : delayOf(place.at) + 0.35 }} className="cursor-pointer" onClick={() => tell(cca3)}>
                  <g transform={`translate(${place.at[0]} ${place.at[1]}) scale(${1 / px})`}>
                    <path d={`M0 0 L${dx} ${dy}`} className="stroke-foreground" strokeWidth="1.6" />
                    <circle r="2.4" className="fill-foreground" />
                    <g transform={`translate(${dx} ${dy})`}><FlagMark flag={place.flag} size={17} /></g>
                  </g>
                </motion.g>
              );
            })}
            {picked && (
              <g transform={`translate(${picked.at[0]} ${picked.at[1]}) scale(${1 / px})`} className="cursor-pointer" onClick={() => { if (revealed) tell(pick!); }}>
                <motion.g initial={reduced ? false : { opacity: 0, y: -26 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}>
                  <path d={`M0 0 L${lean - 7} -13 h14 Z`} className={revealed && !valid ? "fill-danger" : "fill-foreground"} />
                  <g transform={`translate(${lean} -25)`}><FlagMark flag={picked.flag} size={29} frame={revealed && !valid ? "fill-danger" : "fill-foreground"} /></g>
                </motion.g>
              </g>
            )}
            {toldAt && toldCountry && (
              <text
                transform={`translate(${toldAt[0]} ${toldAt[1]}) scale(${1 / px})`} y={toldDy} lang={locale} textAnchor={labelAnchor((toldAt[0] * view.k + view.x - (frame?.box[0][0] ?? 0)) * (frame?.unit ?? 1), frame)}
                className="pointer-events-none fill-foreground stroke-card text-[14px] font-bold" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke"
              >
                {countryName(toldCountry, locale)}
              </text>
            )}
          </g>
        )}
      </svg>

      <p role="status" className="sr-only">{toldCountry ? countryName(toldCountry, locale) : ""}</p>
      {revealed && (
        <p className={cn("geo-glass pointer-events-none absolute flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold shadow-sm", corner)}>
          {t("rarefinds.legendKnown")}
          <span aria-hidden className="flex overflow-hidden rounded-[3px]">{SWATCH.map((color) => <span key={color} className={cn("h-3 w-3.5", color)} />)}</span>
          {t("rarefinds.legendRare")}
        </p>
      )}
      <div className="absolute bottom-3 right-3 z-10 hidden flex-col overflow-hidden rounded-xl border border-border bg-card/90 shadow-md backdrop-blur sm:flex">
        {([["in", 2, Plus], ["out", 0.5, Minus]] as const).map(([name, factor, Icon]) => (
          <button key={name} type="button" onClick={() => zoomBy(factor)} aria-label={t(`rarefinds.zoom.${name}`)} className="flex h-11 w-11 items-center justify-center text-foreground first:border-b first:border-border hover:bg-muted active:scale-95">
            <Icon className="h-5 w-5" aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}

interface Box { x: number; y: number; w: number; h: number }
interface Area { x0: number; y0: number; x1: number; y1: number }
const FLAG_BOX = { w: 31, h: 24 };
const LEGEND = { w: 182, h: 28 };
/** The part of the fitted map that is on screen and not under the dock, in pixels of the map. */
const onScreen = (fit: View, { unit, box: [[left, top], [right, bottom]] }: MapFrame): Area => ({ x0: (left - fit.x) * unit, y0: (top - fit.y) * unit, x1: (right - fit.x) * unit, y1: (bottom - fit.y) * unit - DOCK_PX });
const isFree = (box: Box, taken: readonly Box[]) => taken.every((other) => Math.abs(box.x - other.x) * 2 >= box.w + other.w || Math.abs(box.y - other.y) * 2 >= box.h + other.h);

/** Stands each small flag above its place, or on the nearest free spot around it where places are crowded (all in pixels). */
export function spreadFlags(places: { cca3: string; x: number; y: number }[], taken: readonly Box[], area: Area | null = null): { cca3: string; dx: number; dy: number }[] {
  const boxes = [...taken];
  const inside = ({ x, y, w, h }: Box) => !area || (x - w / 2 >= area.x0 && x + w / 2 <= area.x1 && y - h / 2 >= area.y0 && y + h / 2 <= area.y1);
  return places.map(({ cca3, x, y }) => {
    let best: [number, number] = [0, -19];
    search: for (const reach of [19, 30, 44, 60, 78]) {
      for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const angle = (turn * Math.PI) / 4;
        const spot: [number, number] = [Math.round(Math.sin(angle) * reach * 1.25), Math.round(-Math.cos(angle) * reach)];
        const box = { x: x + spot[0], y: y + spot[1], ...FLAG_BOX };
        if (inside(box) && isFree(box, boxes)) { best = spot; break search; }
      }
    }
    boxes.push({ x: x + best[0], y: y + best[1], ...FLAG_BOX });
    return { cca3, dx: best[0], dy: best[1] };
  });
}

/** Keeps the name of a country at the edge of the map inside the map. */
function labelAnchor(x: number, frame: MapFrame | null): "start" | "middle" | "end" {
  const width = frame ? (frame.box[1][0] - frame.box[0][0]) * frame.unit : 0;
  return x < 80 ? "start" : x > width - 80 ? "end" : "middle";
}

/** A flag in its own proportions on a thin mount, centred on its place. All flags take up the same area. */
function FlagMark({ flag, size, frame = "fill-white" }: { flag: string; size: number; frame?: string }) {
  const ratio = (RATIOS as Record<string, number>)[flag] ?? 1.5;
  const width = size * Math.sqrt(ratio), height = size / Math.sqrt(ratio);
  return (
    <>
      <rect x={-width / 2 - 2} y={-height / 2 - 2} width={width + 4} height={height + 4} rx="3.5" className={frame} />
      <image href={`/flags-true/${flag}.svg`} x={-width / 2} y={-height / 2} width={width} height={height} />
    </>
  );
}

"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { countryName } from "@/data/countries";
import { Compass } from "@/components/map/compass";
import { FlagImage } from "@/components/flag-image";
import { FlagShape, RegionGround, useSize, useWorld } from "@/games/jigsaw/region-map";
import { middleOf, placeLabels, regionView, sizeOf, widestSpot, type RegionShape, type Spot } from "@/games/jigsaw/region";
import { useT } from "@/i18n/I18nProvider";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Smaller than this on screen, a country gets a round marker instead of its outline. */
const TINY_PX = 15;
const INSET = { top: 18, right: 20, bottom: 40, left: 20 };

export interface MapEvent { id: number; code: string; good: boolean; combo: number }

type Tone = "home" | "found" | "missed" | "wrong";
interface Label { code: string; text: string; tone: Tone; at: Spot; width: number }

const LABEL_LOOK: Record<Tone, string> = {
  home: "bg-primary text-primary-foreground",
  found: "bg-success text-white dark:text-emerald-950",
  missed: "bg-amber-400 text-amber-950",
  wrong: "bg-danger text-white dark:text-red-950",
};

/** The country in the middle of its real surroundings. Neighbours are waiting as dashed outlines and fill with their flag once found. */
export function ChainMap({ country, neighbours, found, revealed, hints, event, wrong, trail }: {
  country: Country;
  neighbours: readonly Country[];
  found: ReadonlySet<string>;
  revealed: boolean;
  /** Outline the countries that are still missing. */
  hints: boolean;
  /** The last answer, for the pulse on the map. */
  event: MapEvent | null;
  /** A wrong pick, shown for a moment where it really lies. */
  wrong: Country | null;
  /** Flags of the countries passed so far. */
  trail: readonly string[];
}) {
  const { locale } = useT();
  const de = locale === "de";
  const still = useReducedMotion();
  const { world, failed } = useWorld();
  const [frame, size] = useSize<HTMLDivElement>();
  const around = useMemo(() => neighbours.flatMap((entry) => (entry.ccn3 ? [String(entry.ccn3)] : [])), [neighbours]);
  const home = String(country.ccn3);
  const view = useMemo(() => (world && size ? regionView(world, home, { ...size, around, inset: INSET }) : null), [world, size, home, around]);
  const skip = useMemo(() => new Set([home, ...around]), [home, around]);
  const spots = useMemo(() => new Map(view ? [home, ...around].flatMap((id) => {
    const shape = view.byId.get(id);
    return shape ? [[id, { ...widestSpot(shape, view.width, view.height, 14), tiny: sizeOf(shape.box) < TINY_PX }] as const] : [];
  }) : []), [view, home, around]);

  const labels = useMemo((): Label[] => {
    if (!view) return [];
    const wide = view.width > 560;
    const label = (entry: Country, tone: Tone, shape: RegionShape | undefined): Label[] => {
      const spot = spots.get(String(entry.ccn3))?.at ?? (shape && widestSpot(shape, view.width, view.height, 14).at);
      if (!spot || spot[0] < 0 || spot[1] < 0 || spot[0] > view.width || spot[1] > view.height) return [];
      const text = countryName(entry, locale);
      const combo = tone === "found" && event?.code === entry.cca3 && event.combo > 1 ? 24 : 0;
      return [{ code: entry.cca3, text, tone, at: spots.get(String(entry.ccn3))?.tiny ? [spot[0], spot[1] + 22] : spot, width: text.length * 7 + 18 + combo }];
    };
    const list = [
      ...label(country, "home", undefined),
      ...neighbours.flatMap((entry) => {
        const has = found.has(entry.cca3);
        if (!has && !revealed) return [];
        // On a small map only what just happened is named, the flags do the rest.
        if (has && !wide && event?.code !== entry.cca3) return [];
        return label(entry, has ? "found" : "missed", undefined);
      }),
      ...(wrong ? label(wrong, "wrong", view.byId.get(String(wrong.ccn3))) : []),
    ];
    const placed = placeLabels(list.map(({ at, width }) => ({ at, width, height: 24 })), view.width, view.height - 6);
    return list.map((entry, index) => ({ ...entry, at: placed[index] }));
  }, [view, spots, country, neighbours, found, revealed, event, wrong, locale]);

  const pulse = event && spots.get(String(neighbours.find((entry) => entry.cca3 === event.code)?.ccn3));
  return (
    <div ref={frame} className="absolute inset-0">
      {!view && !failed && <div role="status" className="grid h-full place-items-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" aria-label={de ? "Karte lädt" : "Loading map"} /></div>}
      {view && (
        <svg key={country.cca3} width={view.width} height={view.height} className="prompt-in absolute inset-0 block" role="img" aria-label={de ? `Karte: ${countryName(country, locale)} und Nachbarn` : `Map: ${countryName(country, locale)} and its neighbours`}>
          <RegionGround view={view} skip={skip} />
          {neighbours.map((entry) => {
            const id = String(entry.ccn3), shape = view.byId.get(id), spot = spots.get(id);
            if (!shape || !spot) return null;
            const has = found.has(entry.cca3), missed = revealed && !has;
            if (spot.tiny) {
              return has || missed ? null : <g key={entry.cca3}>
                <path d={shape.d} className="map-land map-border" strokeWidth={0.8} />
                {hints && <circle cx={middleOf(shape.box)[0]} cy={middleOf(shape.box)[1]} r={10} className="fill-primary/15 stroke-primary" strokeWidth={1.8} strokeDasharray="4 3" />}
              </g>;
            }
            if (has || missed) {
              return <motion.g key={entry.cca3} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
                <FlagShape shape={shape} flag={entry.flag} view={view} />
                {missed && <path d={shape.d} className="fill-amber-400/25 stroke-amber-500" strokeWidth={3} strokeLinejoin="round" />}
              </motion.g>;
            }
            return <path key={entry.cca3} d={shape.d} className={cn("map-land", hints ? "stroke-primary" : "map-border")} style={hints ? { fill: "color-mix(in oklch, var(--primary) 13%, var(--map-land))" } : undefined} strokeWidth={hints ? 1.7 : 0.8} strokeDasharray={hints ? "5 4" : undefined} strokeLinejoin="round" />;
          })}
          {wrong && view.byId.get(String(wrong.ccn3)) && <path d={view.byId.get(String(wrong.ccn3))!.d} className="fill-danger/75 stroke-danger" strokeWidth={1.5} />}
          {view.byId.get(home) && <path d={view.byId.get(home)!.d} className="fill-primary stroke-white" strokeWidth={2.2} strokeLinejoin="round" />}
          {/* Drawn last: small states must not disappear below their neighbours. */}
          {neighbours.map((entry) => {
            const spot = spots.get(String(entry.ccn3)), shape = view.byId.get(String(entry.ccn3));
            if (!spot?.tiny || !shape || !(found.has(entry.cca3) || revealed)) return null;
            const [x, y] = middleOf(shape.box), clip = `chain-${entry.cca3}`;
            return <motion.g key={entry.cca3} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
              <clipPath id={clip}><circle cx={x} cy={y} r={10} /></clipPath>
              <image href={`/flags-true/${entry.flag}.svg`} x={x - 16} y={y - 11} width={32} height={22} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
              <circle cx={x} cy={y} r={10} fill="none" className={found.has(entry.cca3) ? "stroke-white" : "stroke-amber-500"} strokeWidth={2.4} />
              <circle cx={x} cy={y} r={11.4} fill="none" className="stroke-slate-800/70" strokeWidth={0.8} />
            </motion.g>;
          })}
          {event?.good && pulse && !still && <motion.circle key={event.id} cx={pulse.at[0]} cy={pulse.at[1]} fill="none" className={event.combo > 1 ? "stroke-orange-500" : "stroke-success"} strokeWidth={4} initial={{ r: 8, opacity: 0.9 }} animate={{ r: 34 + Math.min(5, event.combo) * 10, opacity: 0 }} transition={{ duration: 0.6, ease: "easeOut" }} />}
        </svg>
      )}
      {labels.map((label) => (
        <span
          key={`${label.code}-${label.tone}`} aria-hidden style={{ left: label.at[0], top: label.at[1] }}
          className={cn("pointer-events-none absolute flex h-6 -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-bold leading-none shadow-[0_1px_4px_oklch(0.2_0.03_255/.45)]", LABEL_LOOK[label.tone], label.tone !== "home" && "tile-pop")}
        >
          {label.text}{label.tone === "found" && event?.code === label.code && event.combo > 1 && <span className="rounded-full bg-orange-400 px-1 text-orange-950">×{event.combo}</span>}
        </span>
      ))}
      <Compass />
      {trail.length > 1 && (
        <ol aria-label={de ? "Deine Kette" : "Your chain"} className="absolute bottom-2 left-2.5 z-10 flex max-w-[calc(100%-1.25rem)] items-center rounded-full bg-card/90 px-2.5 py-1.5 shadow-md">
          {trail.map((flag, index) => (
            <li key={`${flag}-${index}`} className="flex items-center">
              {index > 0 && <span aria-hidden className="h-0.5 w-2.5 bg-primary" />}
              <FlagImage code={flag} className={cn("w-6 rounded-[3px]", index === trail.length - 1 && "ring-2 ring-primary")} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

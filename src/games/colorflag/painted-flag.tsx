import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import ratios from "@/data/flag-ratios.json";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { dropArtwork, loadArtwork, type Artwork, type PaintArea } from "./artwork";
import { PAINT_AREAS } from "./deck";

/** The stencils of the current flag; those of the next one load meanwhile, so the change is instant. */
export function useArtwork(code: string | undefined, next: string | undefined) {
  const store = useRef(new Map<string, Artwork>());
  const [ready, setReady] = useState<{ code: string; artwork: Artwork } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!code) return;
    let stopped = false;
    const kept = store.current;
    const load = async (wanted: string) => {
      const known = kept.get(wanted);
      if (known) return known;
      const artwork = await loadArtwork(wanted, PAINT_AREAS[wanted]);
      if (stopped || kept.has(wanted)) { dropArtwork(artwork); return kept.get(wanted); }
      kept.set(wanted, artwork);
      return artwork;
    };
    void load(code).then((artwork) => {
      if (stopped || !artwork) return;
      setReady({ code, artwork });
      for (const [other, old] of kept) if (other !== code && other !== next) { dropArtwork(old); kept.delete(other); }
      if (next) void load(next).catch(() => undefined);
    }).catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; };
  }, [code, next, attempt]);
  useEffect(() => { const kept = store.current; return () => { for (const artwork of kept.values()) dropArtwork(artwork); kept.clear(); }; }, []);
  const retry = useCallback(() => { setFailed(false); setAttempt((value) => value + 1); }, []);
  return { artwork: ready?.code === code ? ready?.artwork ?? null : null, failed, retry };
}

const cutOut = (url: string): CSSProperties => ({ maskImage: `url("${url}")`, maskSize: "100% 100%", maskRepeat: "no-repeat", WebkitMaskImage: `url("${url}")`, WebkitMaskSize: "100% 100%", WebkitMaskRepeat: "no-repeat" });

/** Bare paper in slightly different tones, so that neighbouring areas stay apart before they are painted. */
const PAPER = ["#f3efe6", "#dfd9cb", "#e9e4d8", "#d3ccbc", "#f8f5ee", "#cbc4b4"];
/** The paper is light in both themes, so the marking does not follow the theme's accent. */
const MARK = "oklch(0.55 0.21 330)";
const HATCH = `repeating-linear-gradient(-45deg, ${MARK} 0 5px, oklch(0.95 0.03 330) 5px 13px)`;
/** The rough front edge of a wide brush. */
const BRUSH = "polygon(0 0,93% 0,97% 6%,91% 13%,98% 21%,94% 29%,99% 38%,92% 47%,97% 56%,93% 64%,100% 73%,92% 82%,97% 91%,93% 100%,0 100%)";

export type Coat = { hex: string; from?: string };

/** A flag as a page to colour in: bare paper, one hatched area, paint where it has been answered. */
export function PaintedFlag({ code, areas, artwork, coats, current, mixing, done, locale }: {
  code: string;
  areas: readonly PaintArea[];
  artwork: Artwork;
  /** Paint per area, undefined while it is bare. */
  coats: readonly (Coat | undefined)[];
  /** The area being asked for, -1 between two questions. */
  current: number;
  /** Colour being mixed on the area right now. */
  mixing?: string;
  done: boolean;
  locale: Locale;
}) {
  const ratio = (ratios as Record<string, number>)[code] ?? 1.5, whole = code !== "np";
  const spot = current >= 0 ? areas[current]?.spot : undefined;
  return (
    <div
      role="img" aria-label={done ? (locale === "de" ? "Die fertige Flagge" : "The finished flag") : locale === "de" ? `Flagge zum Ausmalen, Fläche ${current + 1} von ${areas.length} ist markiert` : `Flag to colour in, area ${current + 1} of ${areas.length} is marked`}
      className={cn("relative transition-[width] duration-200", !whole && "drop-shadow-[0_10px_16px_oklch(0.2_0.03_255/.35)]")}
      style={{ width: `min(100cqw, calc((100cqh - 16px) * ${ratio}), 42rem)`, aspectRatio: String(ratio) }}
    >
      <div className={cn("absolute inset-0", whole && "overflow-hidden rounded-xl bg-slate-700 shadow-[0_14px_34px_-14px_oklch(0.2_0.03_255/.6)] ring-1 ring-black/15")}>
        {!whole && <span className="absolute inset-0 bg-slate-600" style={cutOut(artwork.all)} />}
        <span className="absolute inset-0 bg-[#a9a294]" style={cutOut(artwork.rest)} />
        {areas.map((area, index) => {
          const coat = coats[index], asked = index === current;
          return (
            <span key={area.hex} className="absolute inset-0" style={cutOut(artwork.areas[index])}>
              <span className="absolute inset-0" style={{ background: coat?.from ?? (asked && mixing ? mixing : PAPER[index % PAPER.length]) }} />
              {asked && !mixing && <span className="absolute inset-0 animate-pulse" style={{ background: area.spot ? MARK : HATCH }} />}
              {coat && <span className="absolute inset-y-0 -left-2 w-[118%] transition-transform duration-[520ms] ease-out starting:-translate-x-full motion-reduce:transition-none" style={{ background: coat.hex, clipPath: BRUSH }} />}
            </span>
          );
        })}
        {done && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/flags-true/${code}.svg`} alt="" draggable={false} className="absolute inset-0 h-full w-full transition-opacity delay-500 duration-500 starting:opacity-0" />
            {whole && <span className="absolute inset-y-0 -left-1/2 w-1/3 translate-x-[520%] -skew-x-12 bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform delay-700 duration-1000 ease-in-out starting:translate-x-0 motion-reduce:hidden" />}
          </>
        )}
      </div>
      {spot && (
        <span aria-hidden className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2" style={{ left: `${spot[0]}%`, top: `${spot[1]}%`, width: `calc(${spot[2] * 2}% + 22px)` }}>
          <span className="absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 2px white, 0 0 0 5px ${MARK}` }} />
          <span className="absolute inset-0 rounded-full border-4 motion-safe:animate-ping" style={{ borderColor: MARK, animationDuration: "1.6s" }} />
        </span>
      )}
    </div>
  );
}

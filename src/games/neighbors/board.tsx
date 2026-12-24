import { useEffect, useId, useState } from "react";
import { Banknote, Globe2, Landmark, Languages, Map as MapIcon, Milestone, Ruler, UsersRound, Waves, type LucideIcon } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import type { Country, Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BOARD, clueName, clueText, shownNeighbours, type ClueId } from "./rounds";

const ICONS: Record<ClueId, LucideIcon> = { region: Globe2, coast: Waves, subregion: MapIcon, population: UsersRound, capital: Landmark, area: Ruler, language: Languages, currency: Banknote, neighbours: Milestone };

/** Height lines that read as a fingerprint: one picture across the backs of all nine cards. */
const FINGERPRINT = (() => {
  const rings = Array.from({ length: 19 }, (_, ring) => {
    const r = 5 + ring * 10.5;
    const points = Array.from({ length: 72 }, (_, step) => {
      const a = (step / 72) * 2 * Math.PI, radius = r * (1 + 0.1 * Math.sin(2 * a + r * 0.018) + 0.07 * Math.sin(3 * a - r * 0.035) + 0.03 * Math.sin(5 * a + r * 0.06));
      return `${(150 + radius * 0.86 * Math.cos(a)).toFixed(1)} ${(150 + radius * 1.12 * Math.sin(a)).toFixed(1)}`;
    });
    const gap = 40 + ((ring * 37) % 90);
    return `<path d="M${points.join("L")}Z" stroke-dasharray="${gap + 70} 7 ${gap} 6 ${gap * 2} 8" stroke-dashoffset="${ring * 53}"/>`;
  }).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice"><g fill="none" stroke="#000" stroke-width="3.4" stroke-linecap="round">${rings}</g></svg>`)}")`;
})();

function Ridges({ place }: { place: number }) {
  const position = `${(place % 3) * 50}% ${Math.floor(place / 3) * 50}%`;
  return <span aria-hidden className="absolute inset-0 bg-current opacity-20" style={{ maskImage: FINGERPRINT, WebkitMaskImage: FINGERPRINT, maskSize: "300% 300%", WebkitMaskSize: "300% 300%", maskPosition: position, WebkitMaskPosition: position }} />;
}

let outlines: Record<string, { d: string } | undefined> | null = null;
/** Preloads the shapes for the last card. */
export function useOutline(code: string): string | undefined {
  const [shapes, setShapes] = useState(outlines);
  useEffect(() => {
    if (outlines) return;
    let mounted = true;
    import("@/data/country-outlines.json").then((file) => { outlines = file.default.countries; if (mounted) setShapes(outlines); }).catch(() => { /* The card keeps the capital. */ });
    return () => { mounted = false; };
  }, []);
  return shapes?.[code]?.d;
}

/** The country's shape cut out of its flag. */
function FlagShape({ path, flag }: { path: string; flag: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 280 280" aria-hidden className="min-h-0 w-full flex-1">
      <clipPath id={id}><path d={path} /></clipPath>
      <image href={`/flags-true/${flag}.svg`} width="280" height="280" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
      <path d={path} fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Short values may be large where the card is tall; lists stay small. The unit is the height of the card. */
const size = (text: string, list: boolean) => (list ? "text-[clamp(11.5px,9.7cqh,15px)]" : text.length <= 7 ? "text-[clamp(17px,18cqh,28px)]" : text.length <= 10 ? "text-[clamp(16px,15cqh,26px)]" : text.length <= 20 ? "text-[clamp(15px,12.5cqh,22px)]" : "text-[clamp(12.5px,10.5cqh,18px)]");

function Value({ clue, country, locale }: { clue: ClueId; country: Country; locale: Locale }) {
  const text = clueText(clue, country, locale);
  return (
    <>
      {clue === "neighbours" && (
        <span className="mb-1 flex gap-0.5 lg:gap-1.5 [@container(max-height:86px)]:hidden">
          {shownNeighbours(country).map((neighbour) => <FlagImage key={neighbour.cca3} code={neighbour.flag} alt="" className="w-[15px] rounded-[2px] lg:w-7 lg:rounded-[4px]" />)}
        </span>
      )}
      <span lang={locale} className={cn("block hyphens-auto break-words font-display font-bold text-card-foreground", size(text, clue === "neighbours"), "leading-[1.14]")}>{text}</span>
    </>
  );
}

/**
 * Nine cards about one country. Closed ones name their clue and its price, a tap
 * turns them over. After the answer the rest opens too and the middle shows the country itself.
 */
export function ClueBoard({ country, open, prices, solved, outline, locale, onOpen }: {
  country: Country;
  open: ReadonlySet<ClueId>;
  /** Points lost by opening a clue. A clue without an entry cannot be opened now. */
  prices: Partial<Record<ClueId, number>>;
  solved: boolean;
  outline?: string;
  locale: Locale;
  onOpen: (clue: ClueId) => void;
}) {
  const de = locale === "de";
  return (
    <div role="group" aria-label={de ? "Hinweise" : "Clues"} className="grid h-full w-full grid-cols-3 grid-rows-3 gap-2 lg:gap-3">
      {BOARD.map((clue, place) => {
        const Icon = ICONS[clue], price = prices[clue], turned = open.has(clue) || solved, portrait = clue === "capital" && solved && outline;
        const name = clueName(clue, country, locale, turned);
        const label = turned ? `${name}: ${clueText(clue, country, locale)}`
          : price === undefined ? `${name}, ${de ? "noch verdeckt" : "still covered"}`
            : `${name} ${de ? "aufdecken" : "uncover"}${price > 0 ? `, ${de ? `kostet ${price} Punkte` : `costs ${price} points`}` : ""}`;
        return (
          <button
            key={clue} type="button" data-clue={place} aria-label={label} aria-disabled={turned || price === undefined}
            onClick={() => { if (!turned && price !== undefined) onOpen(clue); }}
            className={cn("group relative min-h-0 min-w-0 rounded-2xl text-left perspective-midrange focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring", turned || price === undefined ? "cursor-default" : "cursor-pointer")}
          >
            <span className={cn("absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(.35,1.25,.5,1)] transform-3d motion-reduce:transition-none", turned && "rotate-y-180", !turned && price !== undefined && "pointer-fine:group-hover:-translate-y-0.5 group-active:scale-[.97]")} style={solved && !open.has(clue) ? { transitionDelay: `${place * 45}ms` } : undefined}>
              <span aria-hidden className={cn("absolute inset-0 flex flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl bg-primary p-1.5 text-center text-primary-foreground shadow-[0_6px_16px_-10px_oklch(0.2_0.02_255/.5)] backface-hidden", price === undefined && "brightness-90 saturate-[.7]")}>
                <Ridges place={place} />
                <Icon className={cn("relative h-6 w-6 lg:h-9 lg:w-9", clue === "capital" && "h-7 w-7 lg:h-11 lg:w-11")} strokeWidth={2.1} />
                <span className="relative text-[13px] font-bold leading-tight lg:text-lg">{clueName(clue, country, locale, false)}</span>
                {price !== undefined && price > 0 && <span className="relative rounded-full bg-black/25 px-2 text-xs font-bold leading-5 tabular-nums text-white lg:px-2.5 lg:text-sm lg:leading-6">−{price}</span>}
              </span>
              <span className={cn("absolute inset-0 flex rotate-y-180 flex-col justify-center overflow-hidden rounded-2xl bg-card px-2 py-1.5 shadow-[0_1px_2px_oklch(0.2_0.02_255/.1),0_5px_14px_-8px_oklch(0.2_0.02_255/.28)] backface-hidden [container-type:size] lg:px-4 dark:border dark:border-border dark:shadow-none", solved && !open.has(clue) && !portrait && "bg-card/60 shadow-none")}>
                {portrait ? <>
                  <FlagShape path={portrait} flag={country.flag} />
                  <span className="shrink-0 truncate text-center text-xs font-bold lg:text-base">{clueText(clue, country, locale)}</span>
                </> : <>
                  <span className="mb-0.5 flex items-center gap-1 text-[11.5px] font-medium leading-tight text-muted-foreground lg:mb-1.5 lg:gap-1.5 lg:text-sm"><Icon className="h-3.5 w-3.5 shrink-0 text-primary lg:h-4.5 lg:w-4.5" aria-hidden />{name}</span>
                  <Value clue={clue} country={country} locale={locale} />
                </>}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Arrow keys walk across the board; from anywhere else they start at the first closed card. */
export function useBoardKeys(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
      if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      const at = target?.closest<HTMLElement>("[data-clue]")?.dataset.clue;
      const next = at === undefined ? BOARD.findIndex((_, place) => document.querySelector(`[data-clue="${place}"][aria-disabled="false"]`)) : Number(at) + step;
      if (at !== undefined && Math.abs(step) === 1 && Math.floor(next / 3) !== Math.floor(Number(at) / 3)) return;
      if (next < 0 || next > 8) return;
      document.querySelector<HTMLElement>(`[data-clue="${next}"]`)?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

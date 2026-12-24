import { useSyncExternalStore, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { tileClass } from "@/components/game/answers";
import { FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import ratios from "@/data/flag-ratios.json";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { themeNote, whyNot } from "./notes";

const subscribe = (notify: () => void) => { const query = window.matchMedia("(min-width: 1024px)"); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); };
/** Two columns: the collected countries get a panel of their own. */
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia("(min-width: 1024px)").matches, () => false);

const RATIOS: Record<string, number | undefined> = ratios;
const country = (code: string) => getCountryByCca3(code)!;
const FLIGHT = { type: "spring", stiffness: 380, damping: 34 } as const;

/** The flag flies from the board to the collection; both ends share this id. */
function FlyingFlag({ id, code, className }: { id: string; code: string; className: string }) {
  return <motion.span layoutId={`${id}:${code}`} transition={FLIGHT} className="block shrink-0"><FlagImage code={country(code).flag} className={className} /></motion.span>;
}

/** How many of the set are found, as a ring that closes. */
export function CountRing({ found, total, locale }: { found: number; total: number; locale: Locale }) {
  const length = 2 * Math.PI * 23;
  return (
    <span role="img" aria-label={locale === "de" ? `${found} von ${total} gefunden` : `${found} of ${total} found`} className="relative grid h-14 w-14 shrink-0 place-items-center">
      <svg viewBox="0 0 56 56" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="28" cy="28" r="23" fill="none" strokeWidth="6" className="stroke-primary/15" />
        <circle cx="28" cy="28" r="23" fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - found / total)} className={cn("stroke-primary transition-[stroke-dashoffset] duration-500", found === 0 && "opacity-0")} />
      </svg>
      <span aria-hidden key={found} className={cn("relative font-display text-[17px] font-bold tabular-nums", found > 0 && "tile-pop")}>{found}<span className="text-muted-foreground">/{total}</span></span>
    </span>
  );
}

/** Empty places that fill with the flags found so far. */
export function Shelf({ id, found, total, wide, locale }: { id: string; found: readonly string[]; total: number; wide: boolean; locale: Locale }) {
  const places = Array.from({ length: total }, (_, place) => found[place]);
  if (!wide) return (
    <ol aria-hidden className="relative z-20 flex justify-start gap-1">
      {places.map((code, place) => (
        // The place keeps its size: square flags fit its height, wide ones its width.
        <li key={code ?? place} className={cn("relative aspect-[3/2] min-w-0 max-w-11 flex-1 rounded-[5px]", !code && "border border-dashed border-muted-foreground/35")}>
          {code && <motion.span layoutId={`${id}:${code}`} transition={FLIGHT} className="absolute inset-0 grid place-items-center"><FlagImage code={country(code).flag} className={cn("rounded-[4px]", (RATIOS[country(code).flag] ?? 1.5) < 1.5 ? "h-full" : "w-full")} /></motion.span>}
        </li>
      ))}
    </ol>
  );
  return (
    <section aria-label={locale === "de" ? "Gefunden" : "Found"} className="relative z-20 rounded-3xl bg-card p-5 shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)] dark:border dark:border-border dark:shadow-none">
      <p className="mb-4 flex items-baseline gap-2 font-display font-bold"><span key={found.length} className="tile-pop text-5xl tabular-nums leading-none text-primary">{found.length}</span><span className="text-xl text-muted-foreground">{locale === "de" ? `von ${total} gefunden` : `of ${total} found`}</span></p>
      <ol className="grid grid-cols-2 gap-1.5">
        {places.map((code, place) => (
          <li key={code ?? place} className={cn("flex min-h-10 min-w-0 items-center gap-2 rounded-xl px-2 py-1", code ? "bg-success/10 text-sm font-semibold leading-tight" : "border-2 border-dashed border-border")}>
            {code && <><FlyingFlag id={id} code={code} className="w-8 rounded-[4px]" /><span className="min-w-0 hyphens-auto break-words">{countryName(country(code), locale)}</span></>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const GRID = "grid min-h-0 w-full gap-1.5 [grid-auto-rows:minmax(min-content,1fr)] lg:gap-2.5";

/** The least height at which every row can still be hit with a thumb, upright and on its side (four columns). */
export const BOARD_HEIGHT = "min-h-(--tall) sm:max-lg:landscape:min-h-(--low)";
export function boardHeight(count: number, solution: boolean): CSSProperties {
  const row = solution ? 40 : 46, columns = count > (solution ? 10 : 14) ? 3 : 2;
  return { "--tall": `${Math.ceil(count / columns) * row}px`, "--low": `${Math.ceil(count / 4) * 60}px` } as CSSProperties;
}

/** Columns that keep every tile tall enough for a thumb and the whole board on the screen. */
const pickColumns = (count: number) => cn("sm:max-lg:landscape:grid-cols-4 lg:grid-cols-3", count > 14 ? "grid-cols-3" : "grid-cols-2");
const setColumns = (count: number, solved: boolean) => cn("sm:max-lg:landscape:grid-cols-4", count > 10 ? "grid-cols-3" : "grid-cols-2", solved && count > 10 ? "lg:grid-cols-3" : "lg:grid-cols-2");

const TILE = "min-h-0 gap-2 rounded-xl px-2 py-1 leading-[1.15] lg:min-h-0 lg:gap-3 lg:rounded-2xl lg:px-3";

/** Every country on offer. Found ones hand their flag to the collection, wrong ones say why. */
export function PickBoard({ id, codes, found, wrong, locale, onPick }: { id: string; codes: readonly string[]; found: readonly string[]; wrong: readonly string[]; locale: Locale; onPick: (code: string) => void }) {
  const dense = codes.length > 14;
  return (
    <div role="group" aria-label={locale === "de" ? "Länder" : "Countries"} className={cn(GRID, pickColumns(codes.length))}>
      {codes.map((code) => {
        const isFound = found.includes(code), isWrong = wrong.includes(code), done = isFound || isWrong, name = countryName(country(code), locale);
        return (
          <button
            key={code} type="button" data-cell aria-disabled={done} onClick={() => { if (!done) onPick(code); }}
            aria-label={isFound ? `${name}, ${locale === "de" ? "gefunden" : "found"}` : isWrong ? `${name}, ${whyNot(id, country(code), locale)}` : name}
            className={cn(
              tileClass("open"), TILE, dense ? cn("lg:text-[15px]", name.length > 20 ? "text-[11.5px]" : "text-[12.5px]") : "text-sm lg:text-base", "aria-disabled:pointer-events-none",
              isFound && "border-transparent bg-success/12 text-success shadow-none dark:border-transparent",
              isWrong && "animate-shake border-danger/45 bg-danger/8 text-danger shadow-none dark:border-danger/45",
            )}
          >
            <span className={cn("grid shrink-0 place-items-center", dense ? "w-5 lg:w-9" : "w-7 lg:w-10")}>
              {isFound ? <Check className="tile-pop h-5 w-5 lg:h-6 lg:w-6" strokeWidth={3} aria-hidden />
                : isWrong ? <X className="h-5 w-5 lg:h-6 lg:w-6" strokeWidth={3} aria-hidden />
                  : <FlyingFlag id={id} code={code} className={dense ? "w-5 rounded-[3px] lg:w-9 lg:rounded-[4px]" : "w-7 rounded-[4px] lg:w-10"} />}
            </span>
            <span className="min-w-0 flex-1 hyphens-auto break-words">
              {name}
              {isWrong && <span className={cn("block font-medium", dense ? "hidden text-xs lg:block" : "text-[11.5px] lg:text-xs")}>{whyNot(id, country(code), locale)}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The set itself: covered places while typing, and the complete answer at the end. */
export function SetBoard({ id, codes, found, solved, locale }: { id: string; codes: readonly string[]; found: readonly string[]; solved: boolean; locale: Locale }) {
  const de = locale === "de", many = codes.length > 10;
  return (
    <ul aria-label={de ? "Gesuchte Länder" : "Countries of this set"} className={cn(GRID, setColumns(codes.length, solved))}>
      {codes.map((code, place) => {
        const isFound = found.includes(code), note = themeNote(id, country(code), locale);
        if (!isFound && !solved) return (
          <li key={place} className="grid min-w-0 place-items-center rounded-xl border-2 border-dashed border-border font-display text-xl font-bold text-muted-foreground/60 lg:rounded-2xl lg:text-3xl"><span aria-hidden>?</span><span className="sr-only">{de ? "noch offen" : "still open"}</span></li>
        );
        return (
          <li key={place} className={cn("flex min-w-0 items-center overflow-hidden rounded-xl border-2 lg:rounded-2xl", TILE, many ? "gap-1.5 text-[12px] lg:text-base" : "text-sm lg:text-lg", "font-semibold", isFound ? "tile-pop border-success/50 bg-success/10" : "border-dashed border-amber-600 bg-amber-500/12 dark:border-amber-400")}>
            <FlyingFlag id={id} code={code} className={many ? "w-5 rounded-[3px] lg:w-9 lg:rounded-[5px]" : "w-8 rounded-[4px] lg:w-14 lg:rounded-md"} />
            <span className="min-w-0 flex-1 hyphens-auto break-words">{countryName(country(code), locale)}{note && <span className={cn("mt-0.5 block font-medium text-muted-foreground lg:text-sm", many ? "text-[10.5px]" : "text-[11.5px]")}>{note}</span>}<span className="sr-only">{isFound ? (de ? ", gefunden" : ", found") : de ? ", nicht gefunden" : ", missed"}</span></span>
          </li>
        );
      })}
    </ul>
  );
}

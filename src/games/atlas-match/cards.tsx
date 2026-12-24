import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Globe2, Landmark, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { countryName } from "@/data/countries";
import ratios from "@/data/flag-ratios.json";
import { capitalLabel } from "@/games/aliases";
import type { Country, Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { ATLAS_BOARD_PAIRS, atlasMatchPoints, type AtlasMatchBoard, type AtlasMatchCard } from "./generator";
import { bestGrid, labelSize } from "./turns";

const RATIOS: Record<string, number | undefined> = ratios;
const FLIGHT = { type: "spring", stiffness: 340, damping: 32 } as const;

/** Every back is the same: the lines of an old sea chart, running into a compass rose. */
const BACK = (() => {
  const at = (radius: number, degrees: number) => `${(100 + radius * Math.sin((degrees * Math.PI) / 180)).toFixed(1)} ${(100 - radius * Math.cos((degrees * Math.PI) / 180)).toFixed(1)}`;
  const rays = Array.from({ length: 32 }, (_, i) => `M${at(i % 2 ? 60 : 30, i * 11.25)}L${at(170, i * 11.25)}`).join("");
  const rings = [60, 64, 96, 132, 168].map((radius) => `<circle cx="100" cy="100" r="${radius}"/>`).join("");
  const points = [45, 135, 225, 315, 0, 90, 180, 270].map((angle, i) => {
    const tip = i < 4 ? 34 : 54, foot = i < 4 ? 13 : 12;
    return `<path fill="#f1fbfa" d="M100 100L${at(foot, angle - 45)}L${at(tip, angle)}Z"/><path fill="#0b4350" d="M100 100L${at(foot, angle + 45)}L${at(tip, angle)}Z"/>`;
  }).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><g fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="1.1"><path d="${rays}"/>${rings}</g><g stroke="#f1fbfa" stroke-width="1.6" stroke-linejoin="round">${points}</g></svg>`)}")`;
})();

let outlines: Record<string, { d: string } | undefined> | null = null;
/** Shapes for the back of the names. The cards work without them. */
function useOutlines(wanted: boolean) {
  const [shapes, setShapes] = useState(outlines);
  useEffect(() => {
    if (!wanted || outlines) return;
    let mounted = true;
    import("@/data/country-outlines.json").then((file) => { outlines = file.default.countries; if (mounted) setShapes(outlines); }).catch(() => { /* Names alone will do. */ });
    return () => { mounted = false; };
  }, [wanted]);
  return wanted ? shapes : null;
}

/** The size of the space a board may fill. */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => setRoom({ width: box.clientWidth, height: box.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return [ref, room] as const;
}

const PAPER = "bg-[oklch(0.985_0.006_200)] text-[oklch(0.27_0.045_225)] dark:bg-[oklch(0.935_0.012_205)]";

function Front({ card, id, easy, width, height, shape, locale }: { card: AtlasMatchCard; id: string; easy: boolean; width: number; height: number; shape?: string; locale: Locale }) {
  if (card.face === "flag") {
    const ratio = RATIOS[card.country.flag] ?? 1.5;
    return <motion.span layoutId={id} transition={FLIGHT} className="block" style={{ width: Math.min(width * 0.8, height * 0.74 * ratio) }}><FlagImage code={card.country.flag} alt="" className="w-full rounded-[5px] shadow-[0_3px_9px_-4px_rgb(0_0_0/.45)]" /></motion.span>;
  }
  const label = easy ? countryName(card.country, locale) : capitalLabel(card.country, locale);
  const Icon = easy ? Globe2 : Landmark, corners = height >= 90 && width >= 70 ? 2 : height >= 66 ? 1 : 0, mark = Math.max(12, Math.min(20, width * 0.15));
  return (
    <>
      {shape && <svg viewBox="0 0 280 280" className="absolute inset-[7%] h-[86%] w-[86%]"><path d={shape} className="fill-[oklch(0.62_0.1_195/.2)]" /></svg>}
      {corners > 0 && <Icon className="absolute left-[7%] top-[6%] text-[oklch(0.5_0.1_198)]" style={{ width: mark, height: mark }} strokeWidth={2.2} />}
      {corners > 1 && <Icon className="absolute bottom-[6%] right-[7%] rotate-180 text-[oklch(0.5_0.1_198)]" style={{ width: mark, height: mark }} strokeWidth={2.2} />}
      <span lang={locale} className="relative w-full hyphens-auto break-words px-1 text-center font-display font-bold leading-[1.08]" style={{ fontSize: labelSize(label, width - 10, height - (corners ? mark * 2.6 : 8)) }}>{label}</span>
    </>
  );
}

/**
 * The cards on the table. Pairs that have been found leave an empty place; their
 * flag flies to the collection, which uses the same `layoutId`.
 */
export function CardTable({ board, open, solved, gone, slip, showAll, easy, locale, onTurn }: {
  board: AtlasMatchBoard;
  open: readonly string[];
  solved: readonly string[];
  /** Found pairs that have left the table. */
  gone: readonly string[];
  /** The two open cards are a mistake, not just a try. */
  slip: boolean;
  showAll: boolean;
  easy: boolean;
  locale: Locale;
  onTurn: (id: string) => void;
}) {
  const de = locale === "de";
  const [ref, room] = useRoom();
  const shapes = useOutlines(board.cards.length <= 2 * ATLAS_BOARD_PAIRS.medium);
  const gap = room && room.width > 520 ? 12 : 8;
  const grid = room && bestGrid(board.cards.length, room.width, room.height, gap);
  return (
    <div ref={ref} className="relative min-h-56 w-full flex-1 sm:max-lg:landscape:min-h-48 lg:h-[min(66dvh,36rem)] lg:flex-none">
      {grid && (
        <div role="group" aria-label={de ? "Karten" : "Cards"} className="absolute inset-0 grid content-center justify-center" style={{ gap, gridTemplateColumns: `repeat(${grid.columns}, ${grid.width}px)`, gridAutoRows: `${grid.height}px` }}>
          {board.cards.map((card, place) => {
            const { cca3 } = card.country;
            if (gone.includes(cca3)) return <span key={card.id} aria-hidden className="rounded-xl border border-dashed border-foreground/12 lg:rounded-2xl" />;
            const matched = solved.includes(cca3), lying = open.includes(card.id), turned = matched || lying || showAll, missed = lying && open.length === 2;
            const where = de ? `Reihe ${Math.floor(place / grid.columns) + 1}, Spalte ${(place % grid.columns) + 1}` : `Row ${Math.floor(place / grid.columns) + 1}, column ${(place % grid.columns) + 1}`;
            const what = !turned ? (de ? "verdeckt" : "face down")
              : card.face === "flag" ? (de ? `Flagge: ${countryName(card.country, locale)}` : `Flag: ${countryName(card.country, locale)}`)
                : easy ? countryName(card.country, locale) : `${de ? "Hauptstadt" : "Capital"}: ${capitalLabel(card.country, locale)}`;
            return (
              <button
                key={card.id} type="button" data-card={place} {...(matched ? { "aria-disabled": true } : { "data-cell": "" })} aria-label={`${where}, ${what}`}
                onClick={() => { if (!matched) onTurn(card.id); }}
                className={cn("group relative rounded-xl perspective-midrange focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:rounded-2xl", matched ? "cursor-default" : "cursor-pointer")}
              >
                {/* Laid down by hand: no two cards lie quite the same way. */}
                <span className="tile-pop absolute inset-0 transform-3d" style={{ rotate: `${(((place * 37) % 7) - 3) * 0.35}deg`, animationDelay: `${place * 28}ms` }}>
                  <span className={cn("absolute inset-0 transition-transform duration-[460ms] ease-[cubic-bezier(.3,1.15,.45,1)] transform-3d motion-reduce:transition-none", turned ? "rotate-y-180" : "pointer-fine:group-hover:-translate-y-1 group-active:scale-95")}>
                    <span aria-hidden className="absolute inset-0 overflow-hidden rounded-[inherit] rounded-xl bg-[linear-gradient(150deg,oklch(0.6_0.105_188),oklch(0.42_0.088_208))] shadow-[0_5px_12px_-6px_oklch(0.25_0.06_210/.75)] backface-hidden lg:rounded-2xl">
                      <span className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: BACK }} />
                      <span className="absolute inset-1 rounded-lg border border-white/45 lg:inset-1.5 lg:rounded-xl" />
                    </span>
                    <span aria-hidden className={cn("absolute inset-0 grid rotate-y-180 place-items-center overflow-hidden rounded-xl shadow-[0_8px_18px_-8px_oklch(0.25_0.06_210/.6)] backface-hidden lg:rounded-2xl", PAPER)}>
                      <Front card={card} id={`${board.id}:${cca3}`} easy={easy} width={grid.width} height={grid.height} shape={shapes?.[cca3]?.d} locale={locale} />
                      <span className={cn("absolute inset-0 rounded-[inherit] border-[3px] border-transparent transition-colors delay-300 duration-200 motion-reduce:delay-0", matched ? "border-success" : missed && slip ? "border-danger" : missed && "border-amber-500")} />
                      {matched && <span className="tile-pop absolute right-0.5 top-0.5 grid h-6 w-6 place-items-center rounded-full bg-success text-white shadow-sm lg:right-1.5 lg:top-1.5 lg:h-7 lg:w-7 dark:text-emerald-950" style={{ animationDelay: "320ms", animationFillMode: "backwards" }}><Check className="h-4 w-4" strokeWidth={3.2} /></span>}
                      {missed && slip && <span className="tile-pop absolute right-0.5 top-0.5 grid h-6 w-6 place-items-center rounded-full bg-danger text-white shadow-sm lg:right-1.5 lg:top-1.5 lg:h-7 lg:w-7 dark:text-red-950" style={{ animationDelay: "320ms", animationFillMode: "backwards" }}><X className="h-4 w-4" strokeWidth={3.2} /></span>}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Flags of the pairs found on this board, in the order of finding them. */
export function Collection({ board, gone, easy, wide, locale }: { board: AtlasMatchBoard; gone: readonly string[]; easy: boolean; wide: boolean; locale: Locale }) {
  const de = locale === "de";
  const places = board.countries.map((_, place) => board.countries.find((country) => country.cca3 === gone[place]));
  if (!wide) return (
    <ol aria-hidden className="relative z-20 flex justify-center gap-1.5">
      {places.map((country, place) => (
        <li key={country?.cca3 ?? place} className={cn("relative aspect-[3/2] min-w-0 max-w-10 flex-1 rounded-[5px]", !country && "border border-dashed border-muted-foreground/40")}>
          {country && <motion.span layoutId={`${board.id}:${country.cca3}`} transition={FLIGHT} className="absolute inset-0 grid place-items-center"><FlagImage code={country.flag} className={cn("rounded-[4px]", (RATIOS[country.flag] ?? 1.5) < 1.5 ? "h-full" : "w-full")} /></motion.span>}
        </li>
      ))}
    </ol>
  );
  return (
    <section aria-label={de ? "Gefundene Paare" : "Pairs found"} className="relative z-20 rounded-3xl bg-card p-5 shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)] dark:border dark:border-border dark:shadow-none">
      <p className="mb-4 flex items-baseline gap-2 font-display font-bold"><span key={gone.length} className="tile-pop text-5xl tabular-nums leading-none text-primary">{gone.length}</span><span className="text-xl text-muted-foreground">{de ? `von ${places.length} Paaren gefunden` : `of ${places.length} pairs found`}</span></p>
      <ol className="grid grid-cols-2 gap-1.5">
        {places.map((country, place) => (
          <li key={country?.cca3 ?? place} className={cn("flex min-h-12 min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-1", country ? "bg-success/10" : "border-2 border-dashed border-border")}>
            {country && <>
              <motion.span layoutId={`${board.id}:${country.cca3}`} transition={FLIGHT} className="block w-9 shrink-0"><FlagImage code={country.flag} className="w-9 rounded-[4px]" /></motion.span>
              <span className="min-w-0 text-sm font-semibold leading-tight"><span lang={locale} className="block hyphens-auto break-words">{countryName(country, locale)}</span>{!easy && <span className="block truncate text-xs font-medium text-muted-foreground">{capitalLabel(country, locale)}</span>}</span>
            </>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** All pairs of a finished board, laid out to read. */
export function PairSheet({ board, order, slips, practice, locale }: { board: AtlasMatchBoard; order: readonly string[]; slips: Readonly<Record<string, number>>; practice: boolean; locale: Locale }) {
  const de = locale === "de";
  const pairs = order.map((code) => board.countries.find((country) => country.cca3 === code)).filter((country): country is Country => !!country);
  return (
    <ul aria-label={de ? "Alle Paare" : "All pairs"} className="grid min-h-0 w-full flex-1 grid-cols-2 gap-2 [grid-auto-rows:minmax(min-content,1fr)] sm:max-lg:landscape:grid-cols-3 lg:h-[min(66dvh,36rem)] lg:flex-none lg:gap-3">
      {pairs.map((country) => {
        const missed = slips[country.cca3] ?? 0, capital = capitalLabel(country, locale);
        return (
          <li key={country.cca3} className="relative min-h-14 rounded-2xl bg-card shadow-[0_1px_2px_oklch(0.2_0.02_255/.1),0_5px_14px_-8px_oklch(0.2_0.02_255/.28)] [container-type:size] last:odd:col-span-2 sm:max-lg:landscape:last:odd:col-span-1 dark:border dark:border-border dark:shadow-none">
            <div className="flex h-full items-center gap-2.5 px-2.5 lg:gap-4 lg:px-4 [@container(min-height:120px)]:flex-col [@container(min-height:120px)]:justify-center [@container(min-height:120px)]:gap-2 [@container(min-height:120px)]:text-center">
              <motion.span layoutId={`${board.id}:${country.cca3}`} transition={FLIGHT} className="block w-[min(31cqw,calc(62cqh*1.5),11rem)] shrink-0 [@container(min-height:120px)]:w-[min(64cqw,calc(46cqh*1.5),11rem)]"><FlagImage code={country.flag} className="w-full rounded-[5px]" /></motion.span>
              <span className="min-w-0 [@container(min-height:120px)]:max-w-full">
                <span lang={locale} className="block hyphens-auto break-words font-display text-[15px] font-bold leading-[1.12] lg:text-xl">{countryName(country, locale)}</span>
                {capital && <span className="mt-0.5 flex items-center gap-1 text-[12.5px] leading-tight text-muted-foreground lg:text-base [@container(min-height:120px)]:justify-center"><Landmark className="h-3 w-3 shrink-0 lg:h-4 lg:w-4" aria-hidden /><span className="sr-only">{de ? "Hauptstadt" : "Capital"} </span><span lang={locale} className="min-w-0 hyphens-auto break-words">{capital}</span></span>}
              </span>
            </div>
            {missed > 0 && <span className="absolute right-1.5 top-1.5 rounded-full bg-amber-500/18 px-1.5 text-[11px] font-bold leading-[18px] tabular-nums text-amber-900 dark:text-amber-200">{practice ? (de ? `${missed} Fehler` : `${missed} missed`) : `−${formatNumber(1000 - atlasMatchPoints(missed), locale)}`}</span>}
          </li>
        );
      })}
    </ul>
  );
}

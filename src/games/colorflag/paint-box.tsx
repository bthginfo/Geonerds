import { Check, X } from "lucide-react";
import { KeyHint } from "@/components/game/answers";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

const LIGHT = new Set(["#ffffff"]);

/** The box of paints. A used pan stays in its place, so every colour keeps its spot and its number. */
export function PaintBox({ box, names, used, right, wrong, locale, onPick, className }: {
  box: readonly string[];
  names: readonly string[];
  used: readonly string[];
  /** Set while a mistake is being shown. */
  right?: string;
  wrong?: string;
  locale: Locale;
  onPick: (hex: string) => void;
  className?: string;
}) {
  const de = locale === "de";
  return (
    <div role="group" aria-label={de ? "Malkasten" : "Paint box"} className={cn("grid gap-2 rounded-[26px] bg-card p-2.5 shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.35)] dark:border dark:border-border dark:shadow-none lg:grid-cols-2 lg:gap-2.5 lg:p-3", box.length === 6 ? "grid-cols-3" : box.length === 8 ? "grid-cols-4" : "grid-cols-2", className)}>
      {box.map((hex, index) => {
        const gone = used.includes(hex) && hex !== right, isRight = hex === right, isWrong = hex === wrong, off = gone || !!right;
        return (
          <button
            key={hex} type="button" aria-disabled={off} onClick={() => { if (!off) onPick(hex); }}
            aria-label={`${names[index]}${gone ? (de ? ", schon verwendet" : ", already used") : isRight ? (de ? ", richtig" : ", correct") : isWrong ? (de ? ", falsch" : ", wrong") : ""}`}
            className={cn(
              "relative flex min-h-[4.6rem] items-end justify-center rounded-[18px] p-1.5 shadow-[inset_0_0_0_1px_rgb(0_0_0/.16),inset_0_3px_0_1px_rgb(255_255_255/.22),inset_0_-14px_18px_-10px_rgb(0_0_0/.3)] transition-[transform,opacity,box-shadow] duration-150 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-[5.4rem]",
              !off && "hover:-translate-y-0.5 active:translate-y-0.5 active:scale-[.97]",
              LIGHT.has(hex) && "shadow-[inset_0_0_0_1.5px_rgb(0_0_0/.22),inset_0_-14px_18px_-12px_rgb(0_0_0/.16)]",
              off && !isRight && !isWrong && "opacity-40",
              isRight && "outline-[3px] outline-offset-2 outline-success", isWrong && "animate-shake outline-[3px] outline-offset-2 outline-danger",
            )}
            style={{ background: hex }}
          >
            <span aria-hidden className="absolute left-2 top-2 hidden rounded-md bg-white/90 text-slate-900 lg:block"><KeyHint index={index} plain /></span>
            {(gone || isRight || isWrong) && <span aria-hidden className={cn("tile-pop absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white shadow-sm lg:h-7 lg:w-7", isWrong ? "text-red-700" : "text-emerald-700")}>{isWrong ? <X className="h-4 w-4" strokeWidth={3.4} /> : <Check className="h-4 w-4" strokeWidth={3.4} />}</span>}
            <span aria-hidden className={cn("max-w-full rounded-full bg-white/95 px-2.5 py-0.5 text-[13px] font-semibold leading-snug text-slate-900 shadow-sm lg:px-3 lg:text-[15px]", box.length === 8 && "max-lg:px-1.5 max-lg:text-[11.5px]")}>{names[index]}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface Mix { h: number; s: number; l: number }
export function mixToHex({ h, s, l }: Mix): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  return `#${[0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }).join("")}`;
}

/** Hue, strength and brightness: every track shows what moving it would do. */
export function Mixer({ mix, locale, onChange }: { mix: Mix; locale: Locale; onChange: (mix: Mix) => void }) {
  const de = locale === "de", css = (value: Partial<Mix>) => { const next = { ...mix, ...value }; return `hsl(${next.h} ${next.s}% ${next.l}%)`; };
  const rows = [
    { key: "h", label: de ? "Farbton" : "Hue", max: 359, track: `linear-gradient(90deg,${Array.from({ length: 13 }, (_, step) => `hsl(${step * 30} 90% 50%)`).join(",")})` },
    { key: "s", label: de ? "Kraft" : "Strength", max: 100, track: `linear-gradient(90deg,${css({ s: 0 })},${css({ s: 100 })})` },
    { key: "l", label: de ? "Helligkeit" : "Brightness", max: 100, track: `linear-gradient(90deg,#000,${css({ l: 50 })},#fff)` },
  ] as const;
  return (
    <div className="space-y-2 rounded-[26px] bg-card px-4 py-3 shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.35)] dark:border dark:border-border dark:shadow-none lg:space-y-4 lg:p-5">
      {rows.map((row) => (
        <label key={row.key} className="block">
          <span className="text-[13px] font-semibold lg:text-[15px]">{row.label}</span>
          <input
            type="range" min={0} max={row.max} value={mix[row.key]} onChange={(event) => onChange({ ...mix, [row.key]: Number(event.target.value) })} style={{ background: row.track }}
            className="mt-1 block h-9 w-full cursor-pointer touch-none appearance-none rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/.18)] outline-offset-4 focus-visible:outline-3 focus-visible:outline-ring lg:h-10 [&::-moz-range-thumb]:h-8 [&::-moz-range-thumb]:w-8 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-4 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-moz-range-thumb]:shadow-[0_0_0_1.5px_rgb(0_0_0/.5),0_2px_6px_rgb(0_0_0/.4)] [&::-webkit-slider-thumb]:h-8 [&::-webkit-slider-thumb]:w-8 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-4 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-transparent [&::-webkit-slider-thumb]:shadow-[0_0_0_1.5px_rgb(0_0_0/.5),0_2px_6px_rgb(0_0_0/.4)]"
          />
        </label>
      ))}
    </div>
  );
}

/** The player's colour right against the real one: only side by side does a small difference show. */
export function Comparison({ mine, real, locale }: { mine: string; real: string; locale: Locale }) {
  const side = "flex h-14 flex-1 items-end p-1.5";
  return (
    <div className="flex overflow-hidden rounded-2xl ring-1 ring-black/15 dark:ring-white/20">
      {[[mine, locale === "de" ? "Deine" : "Yours"], [real, locale === "de" ? "Echt" : "Real"]].map(([hex, label], index) => (
        <span key={label} className={cn(side, index === 1 && "justify-end")} style={{ background: hex }}><span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[13px] font-semibold text-slate-900 shadow-sm">{label}</span></span>
      ))}
    </div>
  );
}

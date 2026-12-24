"use client";

import { Check, GraduationCap, X } from "lucide-react";
import type { Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

export type Mood = "calm" | "locked" | "good" | "bad";
export const pointsFor = (round: number) => 100 + round * 50;

const LIGHT: Record<Mood, string> = { calm: "rgb(139 146 255)", locked: "rgb(252 196 60)", good: "rgb(52 224 150)", bad: "rgb(255 104 104)" };
const LAMPS = [{ x: "8%", lean: -26 }, { x: "50%", lean: 0 }, { x: "92%", lean: 26 }];

/** Three soft cones of light. They swing on with every question, meet over the answers and take the colour of the verdict. */
export function StageLights({ mood, turn }: { mood: Mood; turn: number }) {
  const swing = mood === "locked" ? 0 : turn % 2 ? 7 : -7;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ color: LIGHT[mood], transition: "color 350ms ease-out" }}>
      {LAMPS.map(({ x, lean }, index) => (
        <div
          key={x}
          className="absolute -top-6 h-[120vmax] w-[120vmax] origin-top opacity-45 transition-[rotate] duration-1000 ease-[cubic-bezier(.4,0,.2,1)]"
          style={{
            left: `calc(${x} - 60vmax)`,
            rotate: `${lean + swing * (index === 1 ? 1.4 : 1)}deg`,
            background: "conic-gradient(from 165deg at 50% 0, transparent, currentColor 15deg, transparent 30deg)",
            maskImage: "radial-gradient(circle at 50% 0, black, rgb(0 0 0 / .5) 28%, transparent 62%)",
          }}
        />
      ))}
      <div className="absolute inset-x-[-20%] bottom-[-18%] h-1/2" style={{ background: "radial-gradient(50% 50% at 50% 60%, currentColor, transparent)", opacity: 0.22 }} />
    </div>
  );
}

const BLOCK = 10;
const TITLES = { de: ["Geo-Nerd", "Geo-Genie", "Geo-Großmeister", "Geo-Legende"], en: ["Geo-Nerd", "Geo Genius", "Geo Grandmaster", "Geo Legend"] };
/** Every tenth question carries a title. */
export function titleAt(round: number, locale: Locale): string | null {
  return (round + 1) % BLOCK ? null : TITLES[locale][Math.min(TITLES[locale].length - 1, (round + 1) / BLOCK - 1)];
}

interface LadderProps { round: number; marks: readonly boolean[]; locale: Locale }
const blockOf = (round: number) => Array.from({ length: BLOCK }, (_, index) => Math.floor(round / BLOCK) * BLOCK + index);

/** On a phone: one slim flight of stairs up to the next title. */
export function Stairs({ round, marks, locale }: LadderProps) {
  const de = locale === "de", steps = blockOf(round), title = titleAt(steps[BLOCK - 1], locale)!, left = steps[BLOCK - 1] - round;
  return (
    <div className="flex items-end gap-4 lg:hidden">
      <div className="min-w-0 flex-1">
        <p className="font-display text-[26px] font-bold leading-none tabular-nums text-amber-300">{formatNumber(pointsFor(round), locale)} <span className="text-lg">{de ? "Punkte" : "points"}</span></p>
        <p className="mt-1 text-[13px] leading-tight text-slate-300">
          {de ? `Frage ${round + 1}, ` : `Question ${round + 1}, `}
          {left ? (de ? `noch ${left} bis ${title}` : `${left} to go until ${title}`) : de ? `${title} in Sicht` : `${title} in sight`}
        </p>
      </div>
      <div aria-hidden className="flex h-11 w-[42%] max-w-48 shrink-0 items-end gap-[3px]">
        {steps.map((at, index) => (
          <span key={at} className={cn("relative flex-1 rounded-t-[4px] transition-colors duration-300", at < round ? (marks[at] ? "bg-emerald-400" : "bg-red-400") : at === round ? "bg-amber-300 shadow-[0_0_14px_rgb(252_211_77/.8)]" : "bg-white/20")} style={{ height: `${26 + index * 5.6}%` }}>
            {index === BLOCK - 1 && <GraduationCap className={cn("absolute -top-[22px] right-0 h-5 w-5", at <= round ? "text-amber-300" : "text-white/60")} />}
          </span>
        ))}
      </div>
    </div>
  );
}

/** On a wide screen: the whole ladder at the side, the title on top. */
export function Ladder({ round, marks, locale }: LadderProps) {
  const de = locale === "de";
  return (
    <ol aria-label={de ? "Punkteleiter" : "Points ladder"} className="hidden flex-col-reverse gap-1 rounded-3xl bg-slate-950/60 p-3 ring-1 ring-inset ring-white/12 lg:flex">
      {blockOf(round).map((at) => {
        const now = at === round, title = titleAt(at, locale);
        return (
          <li key={at} aria-current={now ? "step" : undefined} className={cn("flex min-h-10 items-center gap-2.5 rounded-xl px-3 font-display text-lg font-bold tabular-nums transition-colors duration-300", now ? "bg-amber-300 text-slate-950" : at < round ? "text-slate-400" : title ? "text-amber-300" : "text-slate-200")}>
            <span className="w-6 text-right text-sm opacity-75">{at + 1}</span>
            {title && <GraduationCap className="h-5 w-5 shrink-0" aria-hidden />}
            <span className="min-w-0 flex-1 text-base leading-tight">{title}</span>
            <span>{formatNumber(pointsFor(at), locale)}</span>
            <span className="grid w-5 place-items-center">
              {at < round && (marks[at]
                ? <Check className="h-4.5 w-4.5 text-emerald-400" strokeWidth={3} aria-label={de ? "richtig" : "right"} />
                : <X className="h-4.5 w-4.5 text-red-400" strokeWidth={3} aria-label={de ? "falsch" : "wrong"} />)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A lifeline. Used ones stay in place, crossed out. */
export function Joker({ label, used, active = false, disabled, onUse, children, usedLabel }: {
  label: string;
  used: boolean;
  /** Switched on for this question. */
  active?: boolean;
  disabled: boolean;
  onUse: () => void;
  children: React.ReactNode;
  usedLabel: string;
}) {
  return (
    <button
      type="button" disabled={disabled || used} onClick={(event) => { event.stopPropagation(); onUse(); }} aria-label={used && !active ? `${label}, ${usedLabel}` : label} aria-pressed={active || undefined}
      className="group flex w-24 flex-col items-center gap-1 rounded-2xl text-[13px] font-semibold leading-tight text-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:text-slate-400"
    >
      <span className={cn(
        "relative grid h-13 w-13 place-items-center overflow-hidden rounded-full border-2 font-display text-lg font-bold transition-[background-color,border-color,transform] group-enabled:group-active:scale-95 motion-reduce:group-enabled:group-active:scale-100",
        active ? "border-amber-300 bg-amber-300 text-slate-950" : used ? "border-white/15 bg-slate-950/50 text-slate-500" : "border-white/35 bg-slate-950/70 text-white group-enabled:group-hover:border-amber-300 group-enabled:group-hover:text-amber-300",
      )}>
        {children}
        {used && !active && <span aria-hidden className="absolute h-0.5 w-full -rotate-45 bg-slate-400" />}
      </span>
      {label}
    </button>
  );
}

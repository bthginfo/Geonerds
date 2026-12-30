"use client";

import { useState } from "react";
import { ArrowRight, Check as Tick, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Final } from "../puzzles";
import { DoorContext, DoorStage, useDoor, type BoardProps, type Outcome } from "./kit";
import { PickBoard } from "./pick";

const TIP = "M100 100L82.4 75.7L100 12L117.6 75.7Z";
/** A star with five points; one shines for every right answer. */
export function BigStar({ lit, className }: { lit: readonly (boolean | undefined)[]; className?: string }) {
  return <svg viewBox="0 0 200 200" aria-hidden className={className}>{Array.from({ length: 5 }, (_, i) => { const on = lit[i]; return <g key={i} transform={`rotate(${i * 72} 100 100)`}><path d={TIP} fill={on ? "#ffd84d" : on === false ? "#59639a" : "#38427c"} stroke={on ? "#fff6c8" : "#8792c9"} strokeWidth={2.5} strokeLinejoin="round" /><path d="M100 100V12L117.6 75.7Z" fill={on ? "#ffb52e" : "#000"} opacity={on ? 0.75 : 0.16} /></g>; })}</svg>;
}

/** The last door: five quick questions, one for each point of the star. */
export function FinalBoard({ puzzle, onDone, done }: BoardProps<Final>) {
  const door = useDoor(), { texts, locale } = door, [results, setResults] = useState<Outcome[]>([]), [step, setStep] = useState(0), part = puzzle.parts[step], result = results[step], lit = results.map((entry) => entry.good), right = lit.filter(Boolean).length;
  if (done) return <DoorStage night ask={texts.final.lit(right)} picture={<div className="relative grid h-full w-full place-items-center"><span className="absolute inset-0" style={{ background: "radial-gradient(circle at 50% 50%, rgb(255 226 122 / .55), transparent 62%)" }} /><BigStar lit={lit} className="relative h-[94cqh] max-w-[94cqw] drop-shadow-[0_0_24px_rgb(255_216_77/.8)]" /></div>} />;
  const next = () => { if (step < puzzle.parts.length - 1) setStep(step + 1); else onDone({ good: right >= 3, quality: right / 5, picked: { label: `${right}/5` } }); };
  const dock = result && <section className={cn("dock-in rounded-3xl border-t-4 bg-card p-4 text-card-foreground shadow-2xl", result.good ? "border-success" : "border-danger")}>
    <p role="status" className={cn("flex items-center gap-2 font-display text-lg font-bold", result.good ? "text-success" : "text-danger")}>{result.good ? <Tick className="h-5 w-5" strokeWidth={3} aria-hidden /> : <X className="h-5 w-5" strokeWidth={3} aria-hidden />}{result.good ? (locale === "de" ? "Richtig!" : "Correct!") : (locale === "de" ? "Leider falsch" : "Not this time")}</p>
    <p className="mt-1 text-[17px] font-bold">{part.answer[locale]}</p>
    <Button size="lg" autoFocus className="mt-3 w-full" onClick={next}>{locale === "de" ? "Weiter" : "Next"}<ArrowRight className="h-5 w-5" aria-hidden /></Button>
  </section>;
  return <DoorContext.Provider value={{ ...door, dock }}>
    <PickBoard key={step} puzzle={part} done={Boolean(result)} onDone={(outcome) => setResults((all) => (all.length > step ? all : [...all, outcome]))} lead={<span className="mb-2 flex items-center gap-2.5 text-[15px] font-semibold text-amber-100"><BigStar lit={lit} className="h-10 w-10" />{texts.final.step(step + 1)}</span>} />
  </DoorContext.Provider>;
}

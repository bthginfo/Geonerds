"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Lightbulb, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed, seededShuffle } from "@/lib/random";
import { cn } from "@/lib/utils";
import { buildDoors, doorPoints } from "./generator";

const PAPER = ["bg-red-700 text-red-50", "bg-emerald-800 text-emerald-50", "bg-rose-800 text-rose-50", "bg-teal-800 text-teal-50", "bg-amber-600 text-slate-950", "bg-slate-700 text-slate-50"];

export function AdventDoorsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [doors] = useState(() => buildDoors(seed, handlers.roundCount === 12 ? 12 : 24));
  // As in a real calendar the numbers are out of order.
  const [calendar] = useState(() => seededShuffle(doors.map((_, i) => i), `${seed}:advent-layout`));
  const layout = usePracticeRounds(calendar, String), total = layout.length;
  const [open, setOpen] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, { good: boolean }>>({});
  const [gained, setGained] = useState(0);
  const log = useRunLog(handlers, total, { name: t("games.advent-doors.name"), icon: "🚪" });
  const panel = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (open !== null) panel.current?.focus({ preventScroll: true });
    else if (last.current !== null) document.getElementById(`door-${last.current}`)?.focus({ preventScroll: true });
  }, [open]);

  const nameOf = (cca3: string) => { const c = getCountryByCca3(cca3); return c ? countryName(c, locale) : cca3; };
  const flagOf = (cca3: string) => getCountryByCca3(cca3)?.flag;
  const door = open === null ? null : doors[open];

  function answer(cca3: string) {
    if (open === null || !door || picked) return;
    const good = cca3 === door.custom.cca3;
    setPicked(cca3);
    setAnswers((all) => ({ ...all, [open]: { good } }));
    const points = doorPoints(good, hinted, log.streak);
    setGained(points);
    log.add({ good, points, cca3: door.custom.cca3, key: String(open), answer: nameOf(door.custom.cca3), subject: door.custom.icon, flag: flagOf(door.custom.cca3), picked: good ? undefined : nameOf(cca3) });
  }
  function close() {
    if (log.complete) { log.finish(); return; }
    last.current = open;
    setOpen(null); setPicked(null); setHinted(false);
  }

  // Clipped, because a swinging door is wider than the screen for a moment.
  return <div className="flex flex-1 flex-col overflow-clip">
    <GameTopBar title={t("games.advent-doors.name")} onExit={handlers.onExit} leave={log.leave}>
      <RoundPill current={Math.min(total, log.marks.length + Number(open !== null && !picked))} total={total} />
      <StreakPill value={log.streak} />
      {!handlers.practice && <ScorePill value={log.score} />}
    </GameTopBar>
    <ProgressBar value={log.marks.length / total} />
    {door && open !== null ? (
      <motion.div key={open} ref={panel} tabIndex={-1} initial={reduced ? false : { opacity: 0, rotateY: -70 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ duration: 0.35 }} style={{ transformPerspective: 1100, transformOrigin: "left center" }} className="play-stage outline-none">
        <section aria-labelledby="door-title" className="flex flex-1 flex-col overflow-hidden rounded-3xl bg-card shadow-lg ring-1 ring-inset ring-border/50 lg:min-h-96">
          <div className={cn("relative grid flex-1 place-items-center", picked ? "py-2.5 lg:py-4" : "py-4", PAPER[open % PAPER.length])}>
            <span aria-hidden className="absolute inset-2.5 rounded-2xl border border-dashed border-current opacity-35" />
            <span aria-hidden className={cn("leading-none drop-shadow-lg lg:text-[clamp(4rem,16dvh,8rem)]", picked ? "text-[2.75rem]" : "text-[clamp(4rem,16dvh,8rem)]")}>{door.custom.icon}</span>
            <h2 id="door-title" className="absolute left-5 top-4 font-display text-4xl font-bold leading-none"><span className="sr-only">{t("adventdoors.door", { n: open + 1 })}</span><span aria-hidden>{open + 1}</span></h2>
          </div>
          <div className={cn("px-5", picked ? "py-3 lg:py-4" : "py-4")}>
            <p className={cn("text-pretty font-semibold leading-snug lg:text-xl", picked ? "text-base" : "text-lg")}>{door.custom.clue[locale]}</p>
            {(hinted || picked) && <p className="mt-2.5 flex gap-2 text-sm leading-relaxed text-muted-foreground"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />{door.custom.hint[locale]}</p>}
            {!hinted && !picked && <Button variant="secondary" size="sm" className="mt-3 min-h-11 gap-2" onClick={() => setHinted(true)}><Lightbulb className="h-4 w-4" aria-hidden />{t(handlers.practice ? "adventdoors.hintPractice" : "adventdoors.hint")}</Button>}
          </div>
        </section>
        <div className="grid gap-3 pt-3 lg:pt-0">
          <p className={cn("text-sm font-semibold lg:font-display lg:text-2xl lg:font-bold", picked && "max-lg:sr-only")}>{t("adventdoors.where")}</p>
          <AnswerTiles options={door.options.map((id) => ({ id, label: nameOf(id), flag: flagOf(id), flagFirst: true }))} correctId={door.custom.cca3} picked={picked} answered={picked !== null} onPick={answer} />
          {picked && (
            <AnswerDock
              good={picked === door.custom.cca3} answer={nameOf(door.custom.cca3)} flag={flagOf(door.custom.cca3)} place={getCountryByCca3(door.custom.cca3)}
              picked={{ label: nameOf(picked), flag: flagOf(picked) }} points={handlers.practice ? 0 : gained} streak={log.streak}
              last={log.complete} onNext={close} nextLabel={log.complete ? undefined : t("adventdoors.next")}
            >
              <p>{door.custom.fact[locale]}</p>
            </AnswerDock>
          )}
        </div>
      </motion.div>
    ) : (
      <div className="mx-auto w-full max-w-[min(48rem,calc((100dvh-9rem)*.78))] px-3 pb-3 pt-3 sm:max-w-3xl sm:px-4 sm:pb-8 sm:pt-6">
        <h2 className="mb-2 text-center font-display text-2xl font-bold sm:text-3xl">{t("adventdoors.pick")}</h2>
        <div className="rounded-[28px] bg-gradient-to-b from-[#12264f] to-[#1d3f63] p-3 shadow-xl ring-4 ring-amber-500/80 sm:p-5">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3">
            {layout.map((i) => {
              const done = answers[i], custom = doors[i].custom, flag = flagOf(custom.cca3);
              return done ? (
                <div key={i} role="img" aria-label={`${t("adventdoors.opened", { n: i + 1, country: nameOf(custom.cca3) })}, ${t(done.good ? "common.correct" : "common.wrong")}`} className={cn("relative grid aspect-square place-items-center rounded-xl bg-amber-50 shadow-inner ring-2 ring-inset sm:aspect-[4/5]", done.good ? "ring-emerald-500" : "ring-rose-400")}>
                  <span aria-hidden className="pb-4 text-3xl sm:text-4xl">{custom.icon}</span>
                  {flag && <FlagImage code={flag} className="absolute bottom-1.5 left-1/2 w-7 -translate-x-1/2 rounded-sm shadow" />}
                  <span className={cn("absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full text-white", done.good ? "bg-emerald-600" : "bg-rose-600")}>{done.good ? <Check className="h-3.5 w-3.5" strokeWidth={3.2} aria-hidden /> : <X className="h-3.5 w-3.5" strokeWidth={3.2} aria-hidden />}</span>
                </div>
              ) : (
                <button key={i} id={`door-${i}`} type="button" onClick={() => { setOpen(i); window.scrollTo({ top: 0 }); }} aria-label={t("adventdoors.door", { n: i + 1 })}
                  className={cn("group relative grid aspect-square place-items-center rounded-xl font-display text-3xl font-bold shadow-md ring-1 ring-inset ring-white/25 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transform-none sm:aspect-[4/5] sm:text-4xl", PAPER[i % PAPER.length])}>
                  <span aria-hidden className="absolute inset-1.5 rounded-lg border border-dashed border-current opacity-40" />
                  {i + 1}
                  <span aria-hidden className="absolute right-2.5 top-1/2 h-1.5 w-1.5 rounded-full bg-amber-300 shadow" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    )}
  </div>;
}

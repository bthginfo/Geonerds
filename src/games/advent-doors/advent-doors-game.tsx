"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Lightbulb } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { AnswerGrid, SeasonEnd, useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed, seededShuffle } from "@/lib/random";
import { cn, formatNumber } from "@/lib/utils";
import { buildDoors, doorPoints } from "./generator";

const PAPER = ["bg-red-700 text-red-50", "bg-emerald-800 text-emerald-50", "bg-rose-800 text-rose-50", "bg-teal-800 text-teal-50", "bg-amber-600 text-slate-950", "bg-slate-700 text-slate-50"];

export function AdventDoorsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const total = handlers.roundCount === 12 ? 12 : 24;
  const [doors] = useState(() => buildDoors(seed, total));
  // As in a real calendar the numbers are out of order.
  const [layout] = useState(() => seededShuffle(doors.map((_, i) => i), `${seed}:advent-layout`));
  const [open, setOpen] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);
  const [answers, setAnswers] = useState<Record<number, { good: boolean }>>({});
  const [order, setOrder] = useState<number[]>([]);
  const log = useRunLog(handlers, total);
  const panel = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (open !== null) panel.current?.focus({ preventScroll: true });
    else if (last.current !== null) document.getElementById(`door-${last.current}`)?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => { if (picked) next.current?.focus({ preventScroll: false }); }, [picked]);

  const nameOf = (cca3: string) => { const c = getCountryByCca3(cca3); return c ? countryName(c, locale) : cca3; };
  const flagOf = (cca3: string) => getCountryByCca3(cca3)?.flag;
  const door = open === null ? null : doors[open];

  function answer(cca3: string) {
    if (open === null || !door || picked) return;
    const good = cca3 === door.custom.cca3;
    setPicked(cca3);
    setAnswers((all) => ({ ...all, [open]: { good } }));
    setOrder((all) => [...all, open]);
    log.add({ good, points: doorPoints(good, hinted, log.streak), cca3: door.custom.cca3 });
  }
  function close() {
    if (log.marks.length >= total) { log.end(); return; }
    last.current = open;
    setOpen(null); setPicked(null); setHinted(false);
  }

  const bar = (
    <GameTopBar title={t("games.advent-doors.name")} onExit={log.done ? log.finish : handlers.onExit} compactMobileTitle>
      {!log.done && <><RoundPill current={log.marks.length} total={total} /><StreakPill value={log.streak} /></>}
      {!handlers.practice && <ScorePill value={log.score} />}
    </GameTopBar>
  );
  if (log.done) {
    return <>{bar}<main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">
      <SeasonEnd log={log} handlers={handlers} name={t("games.advent-doors.name")} icon="🚪"
        detail={t(handlers.practice ? "adventdoors.detailPractice" : "adventdoors.detail", { n: log.correct, total, score: formatNumber(log.score, locale) })}
        items={order.map((i) => ({ label: `${doors[i].custom.icon} ${nameOf(doors[i].custom.cca3)}`, flag: flagOf(doors[i].custom.cca3), good: answers[i].good }))} />
    </main></>;
  }

  return <>{bar}
    <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">
      <ProgressBar value={log.marks.length / total} />
      {door && open !== null ? (
        <motion.div key={open} ref={panel} tabIndex={-1} initial={reduced ? false : { opacity: 0, rotateY: -70 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ duration: 0.35 }} style={{ transformPerspective: 900, transformOrigin: "left center" }} className="mt-4 outline-none">
          <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm" aria-labelledby="door-title">
            <div className={cn("flex items-center gap-4 px-5 py-4", PAPER[open % PAPER.length])}>
              <span aria-hidden className="text-5xl drop-shadow">{door.custom.icon}</span>
              <h2 id="door-title" className="text-lg font-extrabold">{t("adventdoors.door", { n: open + 1 })}</h2>
            </div>
            <div className="p-5">
              <p className="text-pretty text-lg font-semibold leading-snug">{door.custom.clue[locale]}</p>
              {(hinted || picked) && <p className="mt-3 flex gap-2 text-sm leading-relaxed text-muted-foreground"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />{door.custom.hint[locale]}</p>}
              {!hinted && !picked && <Button variant="outline" size="sm" className="mt-3 min-h-11 gap-2" onClick={() => setHinted(true)}><Lightbulb className="h-4 w-4" aria-hidden />{t(handlers.practice ? "adventdoors.hintPractice" : "adventdoors.hint")}</Button>}
            </div>
          </section>
          <p className="mb-2 mt-4 text-sm font-semibold">{t("adventdoors.where")}</p>
          <AnswerGrid className="sm:grid-cols-2" answer={door.custom.cca3} picked={picked} onPick={answer} options={door.options.map((id) => ({ id, label: nameOf(id), flag: flagOf(id) }))} />
          <div role="status" className="mt-3">
            {picked && <div className="rounded-2xl bg-muted/70 p-4">
              <p className="font-bold">{t(picked === door.custom.cca3 ? "adventdoors.right" : "adventdoors.wrong", { country: nameOf(door.custom.cca3) })}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{door.custom.fact[locale]}</p>
              <Button ref={next} size="lg" className="mt-3 w-full gap-2" onClick={close}>{t(log.marks.length >= total ? "adventdoors.finish" : "adventdoors.next")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
            </div>}
          </div>
        </motion.div>
      ) : <>
        <h2 className="mb-3 mt-4 text-center text-lg font-bold">{t("adventdoors.pick")}</h2>
        <div className="rounded-3xl border-4 border-amber-500/80 bg-gradient-to-b from-[#12264f] to-[#1d3f63] p-3 shadow-lg sm:p-4">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5">
            {layout.map((i) => {
              const done = answers[i], custom = doors[i].custom, flag = flagOf(custom.cca3);
              return done ? (
                <div key={i} role="img" aria-label={t("adventdoors.opened", { n: i + 1, country: nameOf(custom.cca3) })} className={cn("relative grid aspect-[4/5] place-items-center rounded-xl bg-amber-50 shadow-inner ring-2 ring-inset", done.good ? "ring-emerald-500" : "ring-rose-400")}>
                  <span aria-hidden className="text-3xl">{custom.icon}</span>
                  {flag && <FlagImage code={flag} className="absolute bottom-1.5 w-7 rounded-sm shadow" />}
                </div>
              ) : (
                <button key={i} id={`door-${i}`} type="button" onClick={() => { setOpen(i); window.scrollTo({ top: 0 }); }} aria-label={t("adventdoors.door", { n: i + 1 })}
                  className={cn("group relative grid aspect-[4/5] place-items-center rounded-xl text-2xl font-black shadow-md ring-1 ring-inset ring-white/25 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transform-none", PAPER[i % PAPER.length])}>
                  <span aria-hidden className="absolute inset-1.5 rounded-lg border border-dashed border-current opacity-40" />
                  {i + 1}
                  <span aria-hidden className="absolute right-2.5 top-1/2 h-1.5 w-1.5 rounded-full bg-amber-300 shadow" />
                </button>
              );
            })}
          </div>
        </div>
      </>}
    </main>
  </>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Clock } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { AnswerGrid, SeasonEnd, streakBonus, useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { newYearOf } from "@/lib/season";
import { sound } from "@/lib/sound";
import { cn, formatNumber } from "@/lib/utils";
import { ChaseMap } from "./chase-map";
import { buildChase, CHASE_ROUNDS, chaseSeconds, newYearIn, ZONE_CITIES, type ZoneCity } from "./zones";

/** Home clocks, most familiar first. One that would give the answer away is skipped. */
const CLOCKS = { en: ["London", "New York", "Tokyo"], de: ["Berlin", "New York", "Tokyo"] };
const TIME_UP = "time-up";

export function MidnightChaseGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [year] = useState(() => newYearOf(new Date()));
  const [rounds] = useState(() => buildChase(handlers.difficulty, seed, year));
  const seconds = chaseSeconds(handlers.difficulty);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [left, setLeft] = useState(seconds);
  const log = useRunLog(handlers, CHASE_ROUNDS);
  const next = useRef<HTMLButtonElement>(null);
  const round = rounds[index];
  const nameOf = (city: ZoneCity) => city[locale];
  const timeIn = (city: ZoneCity, at: number, withDay = false) => new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", { timeZone: city.zone, hour: "2-digit", minute: "2-digit", ...(withDay ? { day: "numeric", month: "long" } as const : {}) }).format(at);
  const [first, ...rest] = CLOCKS[locale].map((name) => ZONE_CITIES.find((c) => c.en === name)!);
  const taken = new Set(round.options.map((c) => newYearIn(c.zone, year)));
  const clock = [first, ...rest].find((c) => !taken.has(newYearIn(c.zone, year))) ?? first;

  const answer = (id: string) => {
    if (picked) return;
    const good = id === round.answer.en;
    setPicked(id);
    log.add({ good, points: good ? Math.round((100 + streakBonus(log.streak)) * DIFFICULTY_MULTIPLIER[handlers.difficulty]) : 0, cca3: round.answer.cca3 });
  };
  const latest = useRef(answer);
  useEffect(() => { latest.current = answer; });
  const running = !handlers.practice && !picked && !log.done;
  useEffect(() => {
    if (!running) return;
    let rest = seconds * 1000, before = performance.now(), whole = seconds;
    const timer = window.setInterval(() => {
      const now = performance.now(), passed = now - before;
      before = now;
      // Reading the rules or leaving the tab stops the clock.
      if (document.hidden || document.querySelector('[role="dialog"]')) return;
      rest -= Math.min(passed, 500);
      const value = Math.max(0, Math.ceil(rest / 1000));
      if (value !== whole) { whole = value; setLeft(value); if (value > 0 && value <= 5) sound.tick(); }
      if (rest <= 0) latest.current(TIME_UP);
    }, 100);
    return () => window.clearInterval(timer);
  }, [running, index, seconds]);
  useEffect(() => { if (picked) next.current?.focus({ preventScroll: true }); }, [picked]);

  function forward() {
    if (index + 1 >= CHASE_ROUNDS) { log.end(); return; }
    setIndex(index + 1); setPicked(null); setLeft(seconds);
  }

  const bar = (
    <GameTopBar title={t("games.midnight-chase.name")} onExit={log.done ? log.finish : handlers.onExit} compactMobileTitle>
      {!log.done && <><RoundPill current={index + 1} total={CHASE_ROUNDS} /><StreakPill value={log.streak} /></>}
      {!handlers.practice && <ScorePill value={log.score} />}
    </GameTopBar>
  );
  if (log.done) {
    return <>{bar}<main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">
      <SeasonEnd log={log} handlers={handlers} name={t("games.midnight-chase.name")} icon="🎆"
        detail={t(handlers.practice ? "midnightchase.detailPractice" : "midnightchase.detail", { n: log.correct, total: CHASE_ROUNDS, score: formatNumber(log.score, locale) })}
        items={rounds.map((r, i) => { const c = getCountryByCca3(r.answer.cca3); return { label: nameOf(r.answer), flag: c?.flag, good: Boolean(log.marks[i]?.good), note: c ? countryName(c, locale) : undefined }; })} />
    </main></>;
  }

  const chosen = round.options.find((c) => c.en === picked) ?? (picked ? round.answer : null);
  const good = picked === round.answer.en;
  return <>{bar}
    <main className="mx-auto w-full max-w-3xl px-3 pb-8 pt-3 sm:px-4">
      <div className="mb-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground"><Clock className="h-4 w-4 shrink-0" aria-hidden />{t("midnightchase.clock", { city: nameOf(clock) })} <strong className="tabular-nums text-foreground">{timeIn(clock, round.at, true)}</strong></p>
          <h2 className="mt-0.5 text-balance text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">{t("midnightchase.ask", { year })}</h2>
        </div>
        {!handlers.practice && <div role="timer" aria-label={t("midnightchase.left", { n: left })} className={cn("grid h-14 w-14 shrink-0 place-items-center rounded-full border-4 text-xl font-black tabular-nums", left <= 5 ? "border-danger text-danger" : "border-amber-500")}>{left}</div>}
      </div>
      <ChaseMap options={round.options} answer={round.answer} picked={chosen} at={round.at} guide={handlers.difficulty === "easy"} reduced={reduced} label={t("midnightchase.map")} nameOf={nameOf} onPick={(city) => answer(city.en)} />
      <AnswerGrid className="mt-3 grid-cols-2" answer={round.answer.en} picked={picked} onPick={answer}
        options={round.options.map((c) => { const country = getCountryByCca3(c.cca3); return { id: c.en, label: `${round.options.indexOf(c) + 1}. ${nameOf(c)}`, detail: [country ? countryName(country, locale) : "", picked ? timeIn(c, round.at) : ""].filter(Boolean).join(" · "), flag: country?.flag }; })} />
      <div role="status" className="mt-3">
        {picked && <div className="flex flex-col gap-3 rounded-2xl bg-muted/70 p-4 sm:flex-row sm:items-center">
          <p className="flex-1 font-bold">{t(good ? "midnightchase.right" : picked === TIME_UP ? "midnightchase.time" : "midnightchase.wrong", { city: nameOf(round.answer) })}</p>
          <Button ref={next} size="lg" className="gap-2" onClick={forward}>{t(index + 1 >= CHASE_ROUNDS ? "midnightchase.finish" : "midnightchase.next")}<ArrowRight className="h-4 w-4" aria-hidden /></Button>
        </div>}
      </div>
    </main>
  </>;
}

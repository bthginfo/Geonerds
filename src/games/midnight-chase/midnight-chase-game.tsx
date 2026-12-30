"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill, TimeBar } from "@/components/game/hud";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { streakBonus, useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { newYearOf } from "@/lib/season";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { ChaseMap } from "./chase-map";
import { buildChase, chaseSeconds, newYearIn, ZONE_CITIES, type ZoneCity } from "./zones";

/** Home clocks, most familiar first. One that would give the answer away is skipped. */
const CLOCKS = { en: ["London", "New York", "Tokyo"], de: ["Berlin", "New York", "Tokyo"] };
const TIME_UP = "time-up";

export function MidnightChaseGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [year] = useState(() => newYearOf(new Date()));
  const [chase] = useState(() => buildChase(handlers.difficulty, seed, year));
  const rounds = usePracticeRounds(chase, (r) => r.answer.en), total = rounds.length;
  const seconds = chaseSeconds(handlers.difficulty);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [left, setLeft] = useState(seconds);
  const [gained, setGained] = useState(0);
  const log = useRunLog(handlers, total, { name: t("games.midnight-chase.name"), icon: "🎆" });
  const round = rounds[index];
  const nameOf = (city: ZoneCity) => city[locale];
  const lang = locale === "de" ? "de-DE" : "en-GB";
  const timeIn = (city: ZoneCity, at: number) => new Intl.DateTimeFormat(lang, { timeZone: city.zone, hour: "2-digit", minute: "2-digit" }).format(at);
  const dayIn = (city: ZoneCity, at: number) => new Intl.DateTimeFormat(lang, { timeZone: city.zone, weekday: "short", day: "numeric", month: "long" }).format(at);
  const [first, ...rest] = CLOCKS[locale].map((name) => ZONE_CITIES.find((c) => c.en === name)!);
  const taken = new Set(round.options.map((c) => newYearIn(c.zone, year)));
  const clock = [first, ...rest].find((c) => !taken.has(newYearIn(c.zone, year))) ?? first;

  const answer = (id: string) => {
    if (picked) return;
    const good = id === round.answer.en;
    setPicked(id);
    const points = good ? Math.round((100 + streakBonus(log.streak)) * DIFFICULTY_MULTIPLIER[handlers.difficulty]) : 0;
    const country = getCountryByCca3(round.answer.cca3), other = round.options.find((c) => c.en === id);
    setGained(points);
    log.add({ good, points, cca3: round.answer.cca3, key: round.answer.en, answer: nameOf(round.answer), subject: country && countryName(country, locale), flag: country?.flag, picked: !good && other ? nameOf(other) : undefined, at: [round.answer.lat, round.answer.lng] });
  };
  const latest = useRef(answer);
  useEffect(() => { latest.current = answer; });
  const running = !handlers.practice && !picked;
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

  function forward() {
    if (log.complete) { log.finish(); return; }
    setIndex(index + 1); setPicked(null); setLeft(seconds);
  }

  const chosen = round.options.find((c) => c.en === picked) ?? (picked ? round.answer : null);
  const good = picked === round.answer.en;
  const country = getCountryByCca3(round.answer.cca3);
  return (
    <div className="dark night-ground flex flex-1 flex-col text-foreground">
      <GameTopBar title={t("games.midnight-chase.name")} onExit={handlers.onExit} leave={log.leave}>
        <RoundPill current={index + 1} total={total} />
        <StreakPill value={log.streak} />
        {!handlers.practice && <ScorePill value={log.score} />}
      </GameTopBar>
      {handlers.practice ? <ProgressBar value={log.marks.length / total} /> : <TimeBar left={left} limit={seconds} paused={picked !== null} />}
      {/* On a computer as wide as the height allows, so that the answer never covers the cities. */}
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pb-3 pt-3 sm:px-4 lg:max-w-[clamp(38rem,calc((100dvh-30.5rem)*2.2+2rem),56rem)] lg:justify-center">
        <div className="flex items-center gap-3">
          {/* The clock at home: the whole question hangs on it. */}
          <div className="shrink-0 rounded-2xl bg-slate-950 px-3 py-1.5 text-center ring-1 ring-inset ring-white/15">
            <p className="text-xs text-slate-300">{t("midnightchase.clock", { city: nameOf(clock) })}</p>
            <p className="font-display text-3xl font-bold leading-none tabular-nums text-amber-300">{timeIn(clock, round.at)}</p>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-balance font-display text-xl font-bold leading-tight sm:text-3xl">{t("midnightchase.ask", { year })}</h2>
            <p className="text-sm text-muted-foreground">{dayIn(clock, round.at)}</p>
          </div>
          {!handlers.practice && <div role="timer" aria-label={t("midnightchase.left", { n: left })} className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full border-4 font-display text-xl font-bold tabular-nums", left <= 5 && !picked ? "border-danger text-danger" : "border-amber-400")}>{left}</div>}
        </div>
        <div className="grid flex-1 place-items-center lg:flex-none"><ChaseMap options={round.options} answer={round.answer} picked={chosen} at={round.at} guide={handlers.difficulty === "easy"} reduced={reduced} label={t("midnightchase.map")} nameOf={nameOf} onPick={(city) => answer(city.en)} /></div>
        <AnswerTiles night trim className="lg:grid-cols-2" correctId={round.answer.en} picked={picked} answered={picked !== null} onPick={answer}
          options={round.options.map((c, i) => { const land = getCountryByCca3(c.cca3); return { id: c.en, label: `${i + 1}. ${nameOf(c)}`, detail: picked ? (locale === "de" ? `${timeIn(c, round.at)} Uhr` : timeIn(c, round.at)) : land ? countryName(land, locale) : undefined, flag: land?.flag, flagFirst: true }; })} />
        {picked && (
          <AnswerDock
            className="-mx-3 sm:mx-0 lg:sticky" good={good} title={picked === TIME_UP ? (locale === "de" ? "Zeit abgelaufen" : "Time’s up") : undefined}
            answer={`${nameOf(round.answer)}${country ? `, ${countryName(country, locale)}` : ""}`} flag={country?.flag} place={country}
            points={handlers.practice ? 0 : gained} streak={log.streak} last={log.complete} onNext={forward}
          />
        )}
      </div>
    </div>
  );
}

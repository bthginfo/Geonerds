"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { GlobeCredit, GlobeHost } from "@/components/globe/globe-host";
import { AnswerDock } from "@/components/game/answer-dock";
import { AnswerTiles } from "@/components/game/answers";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { cn } from "@/lib/utils";
import { cityFlag, cityName, landName, type SunsetCity } from "./cities";
import { FACTS, STORIED } from "./facts";
import type { NameTag } from "./name-tags";
import { pointsFor } from "./points";
import { buildRun, dayOfRun, eveningsOf, LEVELS } from "./run";
import { SunsetScene } from "./scene";
import { SKY } from "./sky";
import { TEXTS } from "./texts";
import { useLayout } from "./use-layout";
import { whyOf } from "./why";

/** Asking, the line on its way to the right city, the answer, and the last look at all lanterns. */
type Phase = "ask" | "setting" | "shown" | "finale";
const TIME_UP = "time-up";
/** A wrong city that would have been next but for a quarter of an hour. */
const CLOSE = 15.5 * 60_000;
/** After a pick the Earth reaches under the answers on a wide screen, so the night gets darker there. */
const SHADE = "before:absolute before:inset-y-0 before:-left-20 before:right-0 before:-z-10 before:bg-[linear-gradient(to_right,transparent,rgb(7_16_31/.88)_6rem)] before:transition-opacity before:duration-500 motion-reduce:before:transition-none";
/** Rough height of the answer panel on a phone, until the first one was measured. */
const DOCK = 252;
/** The chosen answer stays bright while the sun is on its way. */
const CHOSEN = [
  "opacity-100 [&>:nth-child(1)]:border-amber-300 [&>:not(:nth-child(1))]:opacity-50",
  "opacity-100 [&>:nth-child(2)]:border-amber-300 [&>:not(:nth-child(2))]:opacity-50",
  "opacity-100 [&>:nth-child(3)]:border-amber-300 [&>:not(:nth-child(3))]:opacity-50",
  "opacity-100 [&>:nth-child(4)]:border-amber-300 [&>:not(:nth-child(4))]:opacity-50",
];
const PANEL = {
  below: "px-3 pb-[max(10px,env(safe-area-inset-bottom))]",
  low: "relative w-[21rem] pb-2 pl-1 pr-[max(12px,env(safe-area-inset-right))] pt-2",
  beside: "relative w-[clamp(20rem,29vw,25rem)] pb-4 pr-6 pt-[max(1.25rem,calc((100dvh-44rem)/2))]",
};
/** Where the answer panel stands: over the answers, or below them where there is room. */
const DOCKED = { below: "absolute inset-x-0 bottom-0", low: "absolute bottom-0 left-1 right-[max(12px,env(safe-area-inset-right))]", beside: "mt-3" };

export function SunsetLanternsGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), x = TEXTS[locale], lang = locale === "de" ? "de-DE" : "en-GB";
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [day] = useState(() => dayOfRun(seed, Boolean(handlers.challenge)));
  const [evenings] = useState(() => eveningsOf(day));
  const [run] = useState(() => buildRun(handlers.difficulty, seed, day, { recent: handlers.recent, favourites: STORIED }));
  const rounds = usePracticeRounds(run, (r) => r.answer.en), total = rounds.length;
  const level = LEVELS[handlers.difficulty], shown = handlers.difficulty === "easy";
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("ask");
  const [picked, setPicked] = useState<string | null>(null);
  const [gained, setGained] = useState(0);
  /** Counts up when the globe has loaded, and again when it had to be loaded anew. */
  const [scenes, setScenes] = useState(0);
  const log = useRunLog(handlers, total, { name: t("games.sunset-lanterns.name"), icon: "🌙" });
  const scene = useRef<SunsetScene | null>(null);
  const free = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const dock = useRef<HTMLDivElement>(null), dockHeight = useRef(DOCK);
  const layout = useLayout();
  const round = rounds[index];

  const sunset = (city: SunsetCity) => evenings.find((e) => e.city.en === city.en)?.at ?? round.at;
  const clock = (zone: string, at: number) => new Intl.DateTimeFormat(lang, { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(Math.round(at / 60_000) * 60_000);
  const later = (city: SunsetCity) => x.later(Math.round((sunset(city) - round.at) / 60_000));
  const today = new Date(Date.UTC(day.year, day.month - 1, day.day)), date = today.toLocaleDateString(lang, { timeZone: "UTC", ...(handlers.challenge ? {} : { weekday: "long" }), day: "numeric", month: "long" });
  const name = (city: SunsetCity) => cityName(city, locale);
  /** Singapore is the name of the city and of the country. */
  const land = (city: SunsetCity) => (landName(city, locale) === name(city) ? undefined : landName(city, locale));

  // The globe stands in the middle of what the panels leave free.
  const measure = useCallback((next: Phase) => {
    const space = free.current;
    if (!space) return;
    const { left, top, right, bottom } = space.getBoundingClientRect();
    if (dock.current) dockHeight.current = dock.current.offsetHeight;
    const floor = space.parentElement?.getBoundingClientRect().bottom ?? window.innerHeight;
    const covered = layout === "below" && (next === "setting" || next === "shown") ? floor - dockHeight.current : bottom;
    scene.current?.setFrame({ left, top, right, bottom: Math.min(bottom, covered) });
  }, [layout]);

  const good = picked === round.answer.en, chosen = round.options.find((c) => c.en === picked);
  const reveal = (id: string, done: () => void) => {
    const tags = round.options.map((c): NameTag => ({ city: c.en, name: name(c), note: c === round.answer ? undefined : later(c), tone: c === round.answer ? "right" : c.en === id ? "wrong" : "rest" }));
    measure("setting");
    scene.current?.reveal(round, id === round.answer.en, tags, done);
  };
  /** The sun has set: count the answer and explain it. */
  const settle = (id: string) => {
    const right = id === round.answer.en, points = right ? pointsFor(handlers.difficulty, log.streak) : 0;
    const wrong = right ? undefined : round.options.find((c) => c.en === id);
    setGained(points);
    setPhase("shown");
    log.add({
      good: right, points, key: round.answer.en, answer: name(round.answer), subject: land(round.answer), flag: cityFlag(round.answer),
      cca3: round.answer.land ? undefined : round.answer.cca3, picked: wrong && name(wrong), at: [round.answer.lat, round.answer.lng],
    });
  };
  const answer = (id: string) => {
    if (phase !== "ask" || !scenes) return;
    setPicked(id);
    setPhase("setting");
    haptic.tap();
    reveal(id, () => settle(id));
  };
  const latest = useRef(answer);
  useEffect(() => { latest.current = answer; });

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    const next = new SunsetScene({ container, evenings, reduced, borders: handlers.difficulty !== "hard", onPick: (city) => latest.current(city), ...events });
    scene.current = next;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __lanterns?: unknown }).__lanterns = { scene: next, rounds };
    return next;
  }, [evenings, reduced, handlers.difficulty, rounds]);

  useEffect(() => {
    const space = free.current;
    if (!space) return;
    measure(phase);
    const observer = new ResizeObserver(() => measure(phase));
    observer.observe(space);
    if (dock.current) observer.observe(dock.current);
    return () => observer.disconnect();
  }, [scenes, phase, measure]);

  const ask = () => {
    scene.current?.ask(round, {
      tags: shown ? round.options.map((c) => ({ city: c.en, name: name(c), tone: "plain" as const })) : null,
      seconds: handlers.practice ? null : level.seconds,
      onOver: () => latest.current(TIME_UP),
    });
  };
  /** Brings a globe that has just loaded to where the run is. */
  const resume = () => {
    if (scenes === 1) log.begin();
    scene.current?.restore(log.marks.map((mark, i) => ({ city: rounds[i].answer.en, good: mark.good })));
    if (phase === "ask") ask();
    else if (phase === "finale") scene.current?.finale();
    else if (picked) reveal(picked, phase === "setting" ? () => settle(picked) : () => {});
  };
  const loaded = useRef(resume), turned = useRef(ask);
  useEffect(() => { loaded.current = resume; turned.current = ask; });
  useEffect(() => { if (scenes) loaded.current(); }, [scenes]);
  // Only now is it known how much room the new answers leave for the globe.
  useEffect(() => { if (index) turned.current(); }, [index]);
  // The answer appears with its flag at once.
  useEffect(() => { const flag = cityFlag(round.answer); if (flag) new Image().src = `/flags-true/${flag}.svg`; }, [round]);
  // From the question the Tab key leads straight to the answers.
  useEffect(() => { if (scenes && !document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [index, scenes]);

  const next = () => {
    if (phase === "finale" || (log.complete && reduced)) { log.finish(); return; }
    if (log.complete) { setPhase("finale"); scene.current?.finale(); return; }
    setIndex(index + 1);
    setPicked(null);
    setPhase("ask");
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || event.metaKey || event.ctrlKey || event.altKey) return;
      const orbit = scene.current?.orbit, turn: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (!orbit) return;
      if (turn[event.key]) { event.preventDefault(); orbit.nudge(...turn[event.key]); } else if (event.key === "+" || event.key === "=") orbit.zoomBy(0.72); else if (event.key === "-") orbit.zoomBy(1.38);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const columns = layout === "beside" || (layout === "low" && shown) ? "grid-cols-1" : shown ? "grid-cols-3 lg:grid-cols-3" : "grid-cols-2 lg:grid-cols-2";
  const close = !good && chosen && sunset(chosen) - round.at < CLOSE;
  const fact = good || picked === TIME_UP ? FACTS[round.answer.en]?.[locale] : undefined;
  const hint = handlers.challenge ? x.duel(date) : index ? date : shown ? x.tap : handlers.practice ? x.waits : x.moves;
  const question = (
    <div className={cn("transition-opacity duration-300 [text-shadow:0_0_3px_#07101f,0_1px_8px_#07101f] motion-reduce:transition-none", layout === "below" ? "px-4 pt-2 text-center" : layout === "low" ? "mb-2" : "mb-4", layout !== "beside" && (phase === "setting" || phase === "shown") && "opacity-0")}>
      <h2 ref={heading} tabIndex={-1} className={cn("text-balance font-display font-bold leading-tight text-white outline-none", layout === "below" ? "text-[clamp(1.2rem,5.5vw,1.8rem)]" : layout === "low" ? "text-lg" : "text-3xl")}>{phase === "finale" ? x.finale(evenings.length) : x.ask}</h2>
      <p className="mt-0.5 text-sm text-slate-300">{phase === "finale" ? x.own(log.correct, log.correct === total) : hint}</p>
    </div>
  );
  return (
    <div className="dark fixed inset-0 z-[45] flex flex-col overflow-hidden text-foreground" style={{ backgroundColor: SKY.top }}>
      <GlobeHost className="absolute inset-0" background={SKY.top} create={create} onReady={() => setScenes((n) => n + 1)} onExit={() => handlers.onExit?.()} label={x.globe} />
      <div className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.sunset-lanterns.name")} onExit={handlers.onExit} leave={log.leave}>
          <RoundPill current={index + 1} total={total} />
          <StreakPill value={log.streak} />
          {!handlers.practice && <ScorePill value={log.score} />}
        </GameTopBar>
        <ProgressBar value={log.marks.length / total} />
      </div>
      <div className={cn("pointer-events-none relative z-10 flex min-h-0 flex-1", layout === "below" ? "flex-col" : "flex-row")}>
        {layout === "below" && question}
        <div ref={free} className={cn("min-h-0 min-w-0 flex-1", layout !== "below" && "mb-6")} />
        <div className={cn("pointer-events-auto flex flex-col", PANEL[layout], layout === "beside" && cn(SHADE, phase === "ask" || phase === "finale" ? "before:opacity-0" : "before:opacity-100"))}>
          {layout !== "below" && question}
          {phase === "finale" ? <Button size="lg" className="w-full" autoFocus onClick={next}>{x.result}</Button> : (
            <AnswerTiles
              night correctId={round.answer.en} picked={picked} answered={phase === "shown"} disabled={phase === "setting" || !scenes} onPick={answer}
              className={cn(columns, phase === "setting" && chosen && CHOSEN[round.options.indexOf(chosen)], layout !== "beside" && phase === "shown" && "invisible")}
              options={round.options.map((c) => ({ id: c.en, label: name(c), detail: phase !== "shown" ? land(c) : c === round.answer ? x.at(clock(c.zone, round.at)) : later(c) }))}
            />
          )}
          {phase === "shown" && (
            <div ref={dock} className={DOCKED[layout]}>
              <AnswerDock
                className={cn("mx-0", layout === "below" && "sm:mx-3", layout !== "beside" && "lg:mb-3")} good={good} title={picked === TIME_UP ? x.late : close ? x.close : undefined} answer={[name(round.answer), land(round.answer)].filter(Boolean).join(", ")} flag={cityFlag(round.answer)}
                points={handlers.practice ? 0 : gained} streak={log.streak} last={log.complete} nextLabel={log.complete && !reduced ? x.allLanterns : undefined} onNext={next}
              >
                <p><span className="font-semibold text-foreground">{x.sets(clock(round.answer.zone, round.at))}</span> {fact ?? x.why(whyOf(round, day, good ? undefined : chosen), { name, time: (at) => clock(round.answer.zone, at), month: today.toLocaleDateString(lang, { timeZone: "UTC", month: "long" }) })}</p>
              </AnswerDock>
            </div>
          )}
          {layout === "below" && <GlobeCredit className="mt-1.5 text-center text-xs text-slate-400" />}
        </div>
        {layout !== "below" && <GlobeCredit className="absolute bottom-2 left-[max(12px,env(safe-area-inset-left))] text-xs text-slate-300 [text-shadow:0_0_4px_#07101f,0_1px_2px_#07101f]" />}
      </div>
    </div>
  );
}

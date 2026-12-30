"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Crosshair, Heart, Minus, Plus } from "lucide-react";
import { GlobeHost } from "@/components/globe/globe-host";
import { distanceKm, type LatLng } from "@/components/globe/math";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { getCountryByCca3 } from "@/data/countries";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { cn } from "@/lib/utils";
import { explain, goalOf, howClose, judgeRound, namesOf, roundWith } from "./explain";
import css from "./halfway.module.css";
import { citiesOf, createRounds } from "./logic";
import { PAPER } from "./paper";
import { Question } from "./question";
import { HeartScene } from "./scene";
import { roundPoints } from "./scoring";
import { heartSound } from "./sounds";
import { TEXTS } from "./texts";

/** Placing the heart, the birds on their way, the answer. */
type Phase = "aim" | "flying" | "shown";
/** The same line as in halfway.module.css: the question stands beside the globe. */
const BESIDE = "(orientation: landscape) and (min-width: 600px)";
/** Rough height of the answer panel on a phone, until the first one was measured. */
const DOCK = 250;
/** Scallops below the question. */
const SCALLOP = 9;

export function HalfwayHeartsGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), x = TEXTS[locale];
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [run] = useState(() => createRounds(handlers.difficulty, seed, handlers.recent));
  const rounds = usePracticeRounds(run, (round) => round.key), total = rounds.length;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("aim");
  const [heart, setHeart] = useState<LatLng | null>(null);
  const [gained, setGained] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const [status, setStatus] = useState("");
  /** Counts up when the globe has loaded, and again when it had to be loaded anew. */
  const [scenes, setScenes] = useState(0);
  const log = useRunLog(handlers, total, { name: t("games.halfway-hearts.name"), icon: "💗" });
  const scene = useRef<HeartScene | null>(null);
  const root = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), ask = useRef<HTMLDivElement>(null), column = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const crosshair = useRef<HTMLDivElement>(null), dockHeight = useRef(DOCK);
  const round = rounds[index];

  /** The globe stands in the middle of what the panels leave free. */
  const measure = useCallback((next: Phase) => {
    if (!bar.current || !ask.current || !foot.current || !column.current) return;
    if (window.matchMedia(BESIDE).matches) { scene.current?.setLayout({ top: bar.current.offsetHeight, bottom: 0, right: column.current.offsetWidth }); return; }
    if (next === "shown") dockHeight.current = foot.current.offsetHeight;
    scene.current?.setLayout({ top: bar.current.offsetHeight + ask.current.offsetHeight + SCALLOP, bottom: next === "aim" ? foot.current.offsetHeight : dockHeight.current, right: 0 });
  }, []);

  const pick = (point: LatLng) => {
    if (phase !== "aim" || !scenes) return;
    setHeart(point);
    setStatus("");
    scene.current?.setHeart(point);
    haptic.tap();
    heartSound.land();
  };

  const meet = (place: LatLng, then: () => void) => {
    const verdict = judgeRound(round, place);
    scene.current?.meet({ round: roundWith(round, place), heart: place, goal: goalOf(round, place), verdict, away: x.km(verdict.km) }, then);
    measure("flying");
  };
  /** The birds have met: count the round and explain it. */
  const settle = (place: LatLng) => {
    const verdict = judgeRound(round, place), points = roundPoints(verdict, handlers.difficulty, log.streak), goal = goalOf(round, place);
    const [a, b] = namesOf(round, locale);
    setGained(points);
    setPhase("shown");
    log.add({
      key: round.key, good: verdict.good, points, answer: x.couple(a, b), subject: howClose(round, verdict, locale),
      cca3: round.couple ? citiesOf(round.couple)[0].cca3 : undefined, at: [goal.lat, goal.lng], from: [place.lat, place.lng],
    });
  };
  const confirm = () => {
    if (phase !== "aim" || !heart) return;
    setPhase("flying");
    setKeyboard(false);
    setStatus("");
    haptic.tap();
    meet(heart, () => settle(heart));
  };
  const next = () => {
    if (log.complete) { log.finish(); return; }
    setIndex(index + 1);
    setHeart(null);
    setPhase("aim");
    root.current?.focus({ preventScroll: true });
  };

  const latest = useRef({ pick, confirm });
  useEffect(() => { latest.current = { pick, confirm }; });

  const create = useCallback((container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => {
    const made = new HeartScene({ container, reducedMotion: reduced, borders: handlers.difficulty !== "hard", onPick: (point) => { setKeyboard(false); latest.current.pick(point); }, ...events });
    scene.current = made;
    made.setCrosshair(crosshair.current);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __halfwayHearts?: unknown }).__halfwayHearts = { scene: made, rounds };
    return made;
  }, [reduced, handlers.difficulty, rounds]);

  /** A new question, or a globe that had to be loaded anew in the middle of a round. */
  const show = (glide: boolean) => {
    measure(phase);
    scene.current?.ask(round, namesOf(round, locale), glide);
    if (!heart) return;
    scene.current?.setHeart(heart, false);
    if (phase !== "aim") meet(heart, phase === "flying" ? () => settle(heart) : () => {});
  };
  const shown = useRef(show), begin = log.begin;
  useEffect(() => { shown.current = show; });
  useEffect(() => { if (scenes === 1) begin(); if (scenes) shown.current(false); }, [scenes, begin]);
  useEffect(() => { if (index) shown.current(true); }, [index]);

  useEffect(() => {
    measure(phase);
    const observer = new ResizeObserver(() => measure(phase));
    for (const box of [root, ask, foot]) if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [scenes, phase, measure]);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    const degrees = (value: number, plus: string, minus: string) => `${Math.abs(Math.round(value))}° ${value >= 0 ? plus : minus}`;
    const onKey = (event: KeyboardEvent) => {
      const globe = scene.current;
      if (!globe || document.querySelector('[role="dialog"]') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (phase === "flying") { if (event.key === "Enter" || event.key === " " || event.key === "Escape") { event.preventDefault(); globe.skip(); } return; }
      if (globe.busy) return;
      const turn: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (turn[event.key]) { event.preventDefault(); globe.orbit.nudge(...turn[event.key]); if (phase === "aim") setKeyboard(true); return; }
      if (event.key === "+" || event.key === "=") { globe.orbit.zoomBy(0.72); return; }
      if (event.key === "-" || event.key === "_") { globe.orbit.zoomBy(1.38); return; }
      if (event.key !== "Enter" || event.repeat || phase !== "aim" || (event.target as HTMLElement | null)?.closest("button, a, input")) return;
      event.preventDefault();
      const point = globe.center();
      if (heart && distanceKm(heart, point) < Math.max(12, (globe.orbit.distance - 1) * 110)) { latest.current.confirm(); return; }
      globe.orbit.halt();
      setKeyboard(true);
      latest.current.pick(point);
      setStatus(`${x.placed(degrees(point.lat, x.north, x.south), degrees(point.lng, x.east, x.west))} ${x.keysAgain}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, heart, x]);

  const verdict = heart && judgeRound(round, heart), told = phase === "shown" && heart && verdict ? explain(roundWith(round, heart), heart, verdict, locale) : null;
  const land = round.couple?.land && getCountryByCca3(round.couple.land)?.flag;
  return (
    <div ref={root} tabIndex={-1} className={cn("dark text-foreground outline-none", css.game)}>
      <GlobeHost className="absolute inset-0" background={PAPER.dusk} create={create} onReady={() => setScenes((n) => n + 1)} onExit={() => handlers.onExit?.()} label={x.globe} />
      <div ref={crosshair} aria-hidden className={cn("pointer-events-none absolute left-0 top-0 text-[#571735] drop-shadow-[0_0_2px_#fffaf3]", keyboard && phase === "aim" ? "opacity-100" : "opacity-0")}>
        <Crosshair className="h-10 w-10" strokeWidth={2} />
      </div>

      <div ref={bar} className={css.bar}>
        <GameTopBar title={t("games.halfway-hearts.name")} onExit={log.complete ? log.finish : handlers.onExit} leave={log.complete ? undefined : log.leave}>
          <RoundPill current={index + 1} total={total} />
          <StreakPill value={log.streak} />
          {!handlers.practice && <ScorePill value={log.score} />}
        </GameTopBar>
        <ProgressBar value={log.marks.length / total} />
      </div>
      <div ref={column} aria-hidden className={css.column} />
      <div ref={ask} className={css.ask}><Question key={round.key} round={round} locale={locale} /></div>

      {phase === "aim" && scenes > 0 && (
        <div className={css.tools}>
          {([[x.zoomIn, 0.62, Plus], [x.zoomOut, 1.6, Minus]] as const).map(([label, factor, Icon]) => (
            <button key={label} type="button" aria-label={label} onClick={() => scene.current?.orbit.zoomBy(factor)} className="grid h-12 w-12 place-items-center rounded-full bg-[#340c21]/85 text-white hover:bg-[#571735] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><Icon className="h-5 w-5" aria-hidden /></button>
          ))}
        </div>
      )}

      <div ref={foot} className={css.foot}>
        {told && verdict ? (
          <AnswerDock className={cn("mx-0 lg:sticky", css.dock)} good={verdict.good} title={told.title} answer={told.answer} flag={land || undefined} points={handlers.practice ? undefined : gained} streak={log.streak} last={log.complete} onNext={next}>
            {told.lines.map((line) => <p key={line}>{line}</p>)}
          </AnswerDock>
        ) : phase === "aim" && (
          <div className={css.panel}>
            <p className={css.help}>{keyboard ? (heart ? x.keysAgain : x.keys) : heart ? x.move : x.tap}</p>
            <Button size="lg" className="flex w-full" disabled={!heart || !scenes} onClick={confirm}><Heart className="h-5 w-5 fill-current" aria-hidden />{x.meet}</Button>
            <p className="mt-1.5 text-center text-xs text-muted-foreground">{x.credit}</p>
          </div>
        )}
      </div>
      <p className="sr-only" role="status">{status}</p>
    </div>
  );
}

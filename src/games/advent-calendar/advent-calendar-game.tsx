"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { AnswerDock } from "@/components/game/answer-dock";
import type { PlayHandlers } from "@/components/game/game-shell";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, RoundPill, ScorePill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import snow from "@/components/season/sky/snow";
import { getCountryByCca3 } from "@/data/countries";
import { useRunLog } from "@/games/season-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { bells } from "./bells";
import { DoorContext, DoorStage, Flag, flagCode, wallStyle, type Outcome } from "./boards/kit";
import { calendarSeed, calendarYear, DOORS, duelDoors, readOpened, saveOpened, unlockedDoors, type Opened, type OpenedDoors } from "./calendar";
import { Motif } from "./motifs";
import { doorPoints, makeCalendar } from "./puzzles";
import { Houses, houseOf, Night, useStreet, type DoorState } from "./street";
import css from "./street.module.css";
import { TEXTS } from "./texts";

const loadBoard = () => import("./boards");
const Board = dynamic(loadBoard);

/** Milliseconds: the shutters swing, then the view flies into the window. */
const SWING = 380, FLY = 760;

export function AdventCalendarGame(handlers: PlayHandlers) {
  const { t, locale } = useT(), texts = TEXTS[locale], reduced = useReducedMotion() ?? false, { practice, challenge = false } = handlers, only = useGameInfo()?.only;
  const [now, setNow] = useState(() => new Date()), [year] = useState(() => calendarYear(new Date()));
  const seed = challenge ? handlers.seed ?? "duel" : calendarSeed(year), puzzles = useMemo(() => makeCalendar(seed), [seed]);
  const duel = useMemo(() => (challenge ? duelDoors(seed) : null), [challenge, seed]), counts = !challenge && !practice;
  // Practising mistakes: every other door stands open already.
  const [opened, setOpened] = useState<OpenedDoors>(() => (counts ? readOpened(year) : only ? Object.fromEntries(Array.from({ length: DOORS }, (_, i) => i + 1).filter((door) => !only.has(String(door))).map((door) => [door, { good: true, points: 0 }])) : {}));
  const unlocked = unlockedDoors(now), available = duel ?? Array.from({ length: unlocked }, (_, i) => i + 1), waiting = available.filter((door) => !opened[door]);
  const [first] = useState(waiting.length);
  const run = useRunLog(handlers, challenge ? available.length : Math.max(1, first), { name: t("games.advent-calendar.name"), icon: "⭐" });
  const [view, setView] = useState<{ door: number; stage: boolean } | null>(null), [outcome, setOutcome] = useState<(Outcome & Opened) | null>(null), [note, setNote] = useState("");
  const [area, street] = useStreet(), camera = useRef<HTMLDivElement>(null), flakes = useRef<HTMLCanvasElement>(null), moving = useRef(false), last = useRef<HTMLElement | null>(null), body = useRef<HTMLDivElement>(null);
  const today = counts && now.getMonth() === 11 && now.getDate() <= DOORS ? now.getDate() : null;

  // Midnight may pass while the calendar is open.
  useEffect(() => { const look = () => setNow(new Date()), timer = window.setInterval(look, 30_000); document.addEventListener("visibilitychange", look); return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", look); }; }, []);
  useEffect(() => { void loadBoard(); }, []);
  const outside = !view?.stage;
  useEffect(() => { const canvas = flakes.current; return canvas && outside ? snow(canvas, reduced) : undefined; }, [reduced, outside]);
  // The first door that can be opened has the focus, so that Enter opens it.
  useEffect(() => { const timer = window.setTimeout(() => { if (!document.querySelector('[role="dialog"]')) area.current?.querySelector<HTMLElement>("[data-state=today], [data-state=ready]")?.focus({ preventScroll: true }); }, 60); return () => window.clearTimeout(timer); }, [area]);
  // Back on the street, the next door that can be opened has the focus, as soon as the street can be seen again.
  useEffect(() => {
    if (view || !last.current) return;
    const timer = window.setTimeout(() => (area.current?.querySelector<HTMLElement>("[data-state=today], [data-state=ready]") ?? last.current)?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(timer);
  }, [view, area]);
  // A visit counts even when somebody just closes the page after a door or two.
  useCommitOnLeave(run.finish, { active: counts && run.marks.length > 0, hiddenMs: 300_000 });

  const stateOf = (door: number): DoorState => (opened[door] ? "open" : !available.includes(door) ? "shut" : door === today ? "today" : "ready");
  const flight = (element: HTMLElement) => {
    const scene = area.current!.getBoundingClientRect(), box = element.getBoundingClientRect(), scale = Math.min(9, Math.max(scene.width / box.width, scene.height / box.height) * 1.02);
    return { scale, x: scene.left + scene.width / 2 - (box.left + box.width / 2), y: scene.top + scene.height / 2 - (box.top + box.height / 2), originX: box.left + box.width / 2 - scene.left, originY: box.top + box.height / 2 - scene.top };
  };
  const open = async (door: number, element: HTMLElement) => {
    if (moving.current) return;
    moving.current = true; last.current = element; setNote(""); setOutcome(null);
    const known = Boolean(opened[door]);
    setView({ door, stage: false });
    if (!known) bells.open(door);
    if (!reduced && camera.current) {
      if (!known) await new Promise((resolve) => window.setTimeout(resolve, SWING));
      const { scale, x, y, originX, originY } = flight(element);
      camera.current.style.transformOrigin = `${originX}px ${originY}px`;
      await animate(camera.current, { scale: [1, scale], x: [0, x], y: [0, y] }, { duration: FLY / 1000, ease: [0.55, 0, 0.3, 1] });
    }
    setView({ door, stage: true }); window.scrollTo({ top: 0 }); moving.current = false;
  };
  const home = async () => {
    if (moving.current || !view) return;
    moving.current = true;
    const { door } = view, fresh = outcome;
    if (fresh) setOpened((all) => ({ ...all, [door]: { good: fresh.good, points: fresh.points } }));
    setView({ door, stage: false }); setOutcome(null); window.scrollTo({ top: 0 });
    if (!reduced && camera.current) await animate(camera.current, { scale: 1, x: 0, y: 0 }, { duration: 0.6, ease: [0.3, 0, 0.2, 1] });
    setView(null); moving.current = false;
    if (fresh) { if (available.every((other) => other === door || opened[other]) && available.length === DOORS) bells.feast(); else bells.lit(); }
  };

  const puzzle = view ? puzzles[view.door - 1] : null, before = view && !outcome ? opened[view.door] : undefined;
  const settle = (result: Outcome) => {
    if (!puzzle || outcome) return;
    const points = practice ? 0 : doorPoints(result.good, result.quality), flag = puzzle.cca3 ? flagCode(puzzle.cca3) : undefined;
    setOutcome({ ...result, points });
    if (counts) saveOpened(year, puzzle.door, { good: result.good, points });
    run.add({ key: `${puzzle.door}`, good: result.good, points, answer: `${texts.door(puzzle.door)}: ${puzzle.answer[locale]}`, flag, picked: result.good ? undefined : result.picked?.label, cca3: puzzle.cca3 });
  };
  const country = puzzle?.cca3 ? getCountryByCca3(puzzle.cca3) : undefined, all = available.length === DOORS && waiting.length === 0;
  const dock = puzzle && outcome && <AnswerDock className="lg:mb-0" good={outcome.good} answer={puzzle.answer[locale]} flag={puzzle.cca3 ? flagCode(puzzle.cca3) : undefined} picked={outcome.picked} place={country} points={outcome.points} last onNext={() => void home()} nextLabel={texts.back}>{puzzle.fact && <p>{puzzle.fact[locale]}</p>}</AnswerDock>;
  const house = view ? houseOf(street, seed, view.door) : "bell";

  const line = note || (challenge ? (waiting.length ? texts.duel(waiting.length) : texts.duelDone) : practice ? texts.practice
    : all ? texts.all : today && !opened[today] ? texts.today(today) : now.getMonth() !== 11 ? texts.past(year, waiting.length) : waiting.length ? texts.catchUp(waiting.length) : texts.tomorrow(unlocked + 1));
  const exit = () => { if (counts && run.marks.length) run.finish(); else handlers.onExit(); };

  return <div className="dark relative flex min-h-dvh flex-col bg-[#0a0f35] text-foreground">
    <GameTopBar title={t("games.advent-calendar.name")} onExit={exit} leave={counts ? undefined : run.leave}>
      {challenge ? <RoundPill current={Math.min(run.marks.length + (view && !outcome && !before ? 1 : 0), available.length)} total={available.length} /> : null}
      {!practice && <ScorePill value={run.score} />}
    </GameTopBar>
    <div className="relative flex-1" ref={body}>
      <div ref={area} className={css.scene} style={{ "--ground": "clamp(66px, 13cqh, 104px)", visibility: view?.stage ? "hidden" : undefined, height: "calc(100dvh - 3.6rem)" } as React.CSSProperties} inert={Boolean(view)}>
        <Night />
        <div ref={camera} className={css.camera}>
          <Houses street={street} seed={seed} puzzles={puzzles} opened={opened} stateOf={stateOf} opening={view?.door ?? null} feast={all} texts={texts} onDoor={(door, element) => void open(door, element)}
            onShut={(door) => { bells.locked(); setNote(challenge ? texts.notInDuel(door) : texts.notYet(door, new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "long" }).format(new Date(year, 11, door)))); }} />
          <div className={css.ground}>
            <svg viewBox="0 0 1200 12" preserveAspectRatio="none" aria-hidden><path d="M0 12V7C90 1 170 2 260 6S420 11 520 6S700 0 800 5S980 11 1060 6S1160 3 1200 6V12Z" fill="#f3f7ff" /></svg>
            <div className="mx-auto flex h-full max-w-4xl items-center gap-3 px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5">
              <div className="min-w-0 flex-1"><p role="status" aria-live="polite" className="text-balance font-display text-[1.05rem] font-bold leading-tight sm:text-xl">{line}</p>{!challenge && <p className="mt-0.5 text-sm font-medium tabular-nums text-[#465083]">{texts.opened(Object.keys(opened).length)}</p>}</div>
              {run.marks.length > 0 && <Button size="lg" className="shrink-0" onClick={run.finish}>{texts.done}</Button>}
            </div>
          </div>
        </div>
        <canvas ref={flakes} aria-hidden className={css.snow} />
      </div>
      {view?.stage && puzzle && <div className={cn(css.wall, "relative min-h-[calc(100dvh-3.6rem)] motion-safe:animate-[page-in_.25s_ease-out]")} style={wallStyle(house)}>
        <DoorContext.Provider value={{ house, locale, texts, reduced, dock }}>
          {before ? <DoorStage ask={puzzle.ask[locale]} picture={<Motif kind={puzzle.kind} className="h-[88cqh] max-w-[88cqw] self-end" />}>
            <div className="rounded-2xl bg-card p-4 text-card-foreground"><div className="flex items-center gap-2.5 text-lg font-bold leading-snug">{puzzle.cca3 && <Flag cca3={puzzle.cca3} className="w-9 shrink-0 rounded-[4px]" />}{puzzle.answer[locale]}</div>{puzzle.fact && <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{puzzle.fact[locale]}</p>}<p className="mt-2 text-[15px] font-semibold tabular-nums">{practice ? texts.beforePractice : texts.before(before.points)}</p></div>
            <Button size="lg" autoFocus className="w-full" onClick={() => void home()}>{texts.back}</Button>
          </DoorStage> : <Board puzzle={puzzle} done={Boolean(outcome)} onDone={settle} />}
        </DoorContext.Provider>
      </div>}
    </div>
  </div>;
}

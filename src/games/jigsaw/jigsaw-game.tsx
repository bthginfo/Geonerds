"use client";

import { useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { Lightbulb } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { KeyHint, useNumberKeys } from "@/components/game/answers";
import { FlagImage } from "@/components/flag-image";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { COUNTRIES, countryName } from "@/data/countries";
import { pickFresh } from "@/games/recent";
import { GameLoadState } from "@/games/load-state";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";
import { JigsawBoard, PieceShape, PieceThumb, pieceTint } from "./board";
import { JIGSAW_PRESENTATION, compassSector, eligibleNeighborPuzzles, neighborRunSummary, placementFits, type CompassSector, type NeighborPuzzle } from "./puzzle";
import { middleOf, regionView, sizeOf, type RegionShape, type Spot } from "./region";
import { useSize, useWorld } from "./region-map";

const BONUS = { easy: 0, medium: 35, hard: 70 };
const MISS_POINTS = { easy: 10, medium: 16, hard: 24 };
const HINT_POINTS = 70;
const HINT_AFTER = 2;
/** The finger must not cover the piece it holds. */
const TOUCH_LIFT = 58;
const INSET = { top: 18, right: 20, bottom: 18, left: 20 };
const NONE: ReadonlySet<string> = new Set();

const anchorKey = (puzzle: NeighborPuzzle) => puzzle.anchor.cca3;

export function JigsawGame({ difficulty, roundCount, practice, seed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const name = (country: Country) => countryName(country, locale);
  const still = useReducedMotion();
  const { namedPieces } = JIGSAW_PRESENTATION[difficulty];
  const { world, failed } = useWorld();

  const [base] = useState(() => seed ?? newRunSeed());
  const dealt = useMemo(() => {
    if (!world) return [];
    const eligible = eligibleNeighborPuzzles(COUNTRIES, new Set(world.byId.keys()), difficulty);
    const random = createSeededRandom(`${base}:jigsaw`);
    return pickFresh(eligible, anchorKey, roundCount || eligible.length, random, recent)
      .map((puzzle) => ({ ...puzzle, neighbors: pickFresh(puzzle.neighbors, (country) => country.cca3, puzzle.neighbors.length, random) }));
  }, [world, difficulty, roundCount, base, recent]);
  const puzzles = usePracticeRounds(dealt, anchorKey);
  const totalPieces = useMemo(() => neighborRunSummary(puzzles).total, [puzzles]);

  const [idx, setIdx] = useState(0);
  const puzzle = puzzles[idx] as NeighborPuzzle | undefined;
  const [placed, setPlaced] = useState<ReadonlySet<string>>(NONE);
  const [latest, setLatest] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [missAt, setMissAt] = useState<{ at: Spot; id: number } | null>(null);
  const [missed, setMissed] = useState<Country | null>(null);
  const [hint, setHint] = useState<{ sector: CompassSector; code: string } | null>(null);
  const [cursor, setCursor] = useState<Spot | null>(null);
  /** What the finished neighbourhood brought: shown in the dock. */
  const [closed, setClosed] = useState<{ earned: number; missed: ReadonlySet<string> } | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [done, setDone] = useState(0);

  const { schedule, clearTimers } = useGameTimeouts();
  const run = useRef({ started: Date.now(), score: 0, streak: 0, best: 0, pieces: 0, finished: false, busy: false, moving: false, review: [] as ReviewItem[], hits: new Set<string>() });
  const round = useRef({ placed: new Set<string>(), missed: new Map<string, number>(), misses: 0, hinted: false, earned: 0 });

  const [frame, size] = useSize<HTMLDivElement>();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const view = useMemo(() => (world && size && puzzle
    ? regionView(world, String(puzzle.anchor.ccn3), { ...size, around: puzzle.neighbors.map((country) => String(country.ccn3)), inset: INSET }) : null), [world, size, puzzle]);
  const shapes = useMemo(() => new Map<string, RegionShape>(view && puzzle ? [puzzle.anchor, ...puzzle.neighbors].flatMap((country) => {
    const shape = view.byId.get(String(country.ccn3));
    return shape ? [[country.cca3, shape] as const] : [];
  }) : []), [view, puzzle]);

  // The piece in the air: moved without rendering, so it sticks to the finger.
  const flyX = useMotionValue(0), flyY = useMotionValue(0), flyScale = useMotionValue(1);
  const grip = useRef<{ id: number; code: string; x: number; y: number; touch: boolean; lifted: boolean; tile: HTMLElement } | null>(null);
  const suppressClick = useRef(false);

  function finish() {
    if (run.current.finished) return;
    run.current.finished = true;
    clearTimers();
    const { score: points, best, pieces, review, hits, started } = run.current;
    onFinish({
      score: points, correct: pieces, total: Math.max(1, pieces), bestStreak: best, durationMs: Date.now() - started,
      mode: "neighbor-jigsaw", countryHits: [...hits], review, marks: review.map((item) => item.good),
    });
  }

  if (failed || !world || !puzzle) return <GameLoadState onExit={onExit} failed={failed} empty={!!world && !puzzle} />;
  const { anchor, neighbors } = puzzle;
  const complete = placed.size === neighbors.length;
  const last = idx + 1 >= puzzles.length;
  const tintOf = (country: Country) => (namedPieces ? undefined : pieceTint(neighbors.indexOf(country)));
  const byCode = (code: string | null) => neighbors.find((country) => country.cca3 === code);
  const active = byCode(selected), remaining = neighbors.filter((country) => !placed.has(country.cca3));
  /** More pieces than fit next to each other on a phone. */
  const swipes = remaining.length > 3;
  const allOf = de ? `${neighbors.length === 2 ? "Beide" : `Alle ${neighbors.length}`} Nachbarn` : `${neighbors.length === 2 ? "Both" : `All ${neighbors.length}`} neighbours`;
  const label = (country: Country) => (namedPieces ? name(country) : de ? "Dieses Teil" : "This piece");

  /** Board scale, but never too large to handle or too small to see. */
  function dragScale(code: string): number {
    const whole = view?.whole(String(byCode(code)?.ccn3));
    if (!whole || !view) return 1;
    const span = Math.max(0.5, sizeOf(whole.box));
    return Math.min(Math.max(1, 30 / span), (Math.min(view.width, view.height) * 0.62) / span);
  }
  const thumbScale = (code: string) => {
    const whole = view?.whole(String(byCode(code)?.ccn3));
    return whole ? 62 / Math.max(0.5, sizeOf(whole.box)) : 1;
  };
  const tileOf = (code: string) => trayRef.current?.querySelector<HTMLElement>(`[data-piece="${code}"]`);

  function lift(code: string, x: number, y: number) {
    const target = dragScale(code);
    flyX.set(x); flyY.set(y);
    flyScale.set(Math.min(thumbScale(code), target * 1.2));
    animate(flyScale, target, { type: "spring", stiffness: 500, damping: 30 });
    setLifted(code); setSelected(null); setHint((old) => (old?.code === code ? old : null)); setMissed(null);
    haptic.tap();
  }

  /** Moves the piece in the air and puts it down there. */
  async function fly(x: number, y: number, scale: number, spring: boolean) {
    if (still) return;
    const move = spring ? { type: "spring" as const, stiffness: 420, damping: 27, mass: 0.7 } : { duration: 0.3, ease: "easeInOut" as const };
    await Promise.all([animate(flyX, x, move), animate(flyY, y, move), animate(flyScale, scale, move)]);
  }

  async function back(code: string) {
    const tile = tileOf(code)?.getBoundingClientRect();
    if (tile) await fly(tile.left + tile.width / 2, tile.top + 40, thumbScale(code), false);
    setLifted(null);
  }

  function countMiss(code: string, at: Spot) {
    const { current: state } = run, country = byCode(code);
    round.current.misses += 1;
    round.current.missed.set(code, (round.current.missed.get(code) ?? 0) + 1);
    state.streak = 0;
    setStreak(0); setMisses(round.current.misses); setMissed(country ?? null);
    setMissAt((old) => ({ at, id: (old?.id ?? 0) + 1 }));
    schedule(() => setMissAt(null), 800);
    if (!practice) { state.score = Math.max(0, state.score - MISS_POINTS[difficulty]); setScore(state.score); }
    sound.wrong(); haptic.error();
  }

  /** Tries a piece at a point of the board. `air` is false when it was tapped into place instead of dragged. */
  async function attempt(code: string, at: Spot, air: boolean) {
    const { current: state } = run;
    const country = byCode(code), shape = shapes.get(code);
    if (!view || !country || !shape || state.finished || state.busy || round.current.placed.has(code)) { setLifted(null); return; }
    if (!placementFits(at, code, shapes, view, difficulty)) {
      countMiss(code, at);
      state.busy = true;
      if (air) await back(code);
      // It stays chosen: the hint and the next tap are for this piece.
      setSelected(code);
      state.busy = false;
      return;
    }
    round.current.placed.add(code);
    state.busy = true;
    state.streak += 1; state.pieces += 1;
    state.best = Math.max(state.best, state.streak);
    state.hits.add(code);
    const points = practice ? 0 : 110 + state.streak * 20 + BONUS[difficulty];
    state.score += points; round.current.earned += points;
    const board = boardRef.current?.getBoundingClientRect();
    if (board) {
      if (!air) { const tile = tileOf(code)?.getBoundingClientRect(); if (tile) lift(code, tile.left + tile.width / 2, tile.top + 40); }
      // A country that runs out of the window settles in the part that can be seen.
      const whole = view.whole(String(country.ccn3)), scale = dragScale(code);
      const [x, y] = scale === 1 && whole ? middleOf(whole.box) : middleOf([[Math.max(0, shape.box[0][0]), Math.max(0, shape.box[0][1])], [Math.min(view.width, shape.box[1][0]), Math.min(view.height, shape.box[1][1])]]);
      await fly(board.left + x, board.top + y, scale, true);
    }
    sound.correct(); haptic.success();
    setLifted(null); setSelected(null); setHint(null); setMissed(null); setCursor(null);
    setScore(state.score); setStreak(state.streak); setDone(state.pieces);
    setLatest(code);
    setPlaced(new Set(round.current.placed));
    state.busy = false;
    if (round.current.placed.size === puzzle!.neighbors.length) closeRound();
  }

  function closeRound() {
    const trouble = [...round.current.missed.keys()].flatMap((code) => { const country = byCode(code); return country ? [name(country)] : []; });
    run.current.hits.add(anchor.cca3);
    const names = trouble.length ? new Intl.ListFormat(locale, { type: "conjunction" }).format(trouble) : "";
    run.current.review.push({
      key: anchor.cca3, good: !trouble.length && !round.current.hinted, helped: !trouble.length && round.current.hinted, answer: name(anchor), flag: anchor.flag,
      subject: trouble.length ? (de ? `daneben bei ${names}` : `missed with ${names}`) : round.current.hinted ? (de ? "mit Tipp gelöst" : "solved with a hint") : de ? `${neighbors.length === 2 ? "beide" : `alle ${neighbors.length}`} Nachbarn auf Anhieb` : `${neighbors.length === 2 ? "both" : `all ${neighbors.length}`} neighbours first try`,
    });
    const summary = { earned: round.current.earned, missed: new Set(round.current.missed.keys()) };
    schedule(() => setClosed(summary), 750);
  }

  function next() {
    if (run.current.finished || !complete || run.current.moving) return;
    if (last) { finish(); return; }
    round.current = { placed: new Set(), missed: new Map(), misses: 0, hinted: false, earned: 0 };
    setPlaced(NONE); setLatest(null); setSelected(null); setMisses(0); setMissed(null); setHint(null); setCursor(null); setClosed(null);
    setIdx(idx + 1);
    trayRef.current?.scrollTo({ left: 0 });
  }

  function choose(code: string, focusBoard = false) {
    if (run.current.busy || placed.has(code)) return;
    setSelected((old) => (old === code && !focusBoard ? null : code));
    setHint((old) => (old?.code === code ? old : null)); setMissed(null);
    haptic.tap();
    if (focusBoard) { setCursor([view!.width / 2, view!.height / 2]); boardRef.current?.focus({ preventScroll: true }); }
  }

  function showHint() {
    const target = active && shapes.get(active.cca3), home = shapes.get(anchor.cca3);
    if (!target || !home || misses < HINT_AFTER || hint) return;
    const centre = (shape: RegionShape) => { const [cx, cy] = middleOf(shape.box); return { cx, cy }; };
    round.current.hinted = true;
    setHint({ sector: compassSector(centre(home), centre(target)), code: active.cca3 });
    if (!practice) { run.current.score = Math.max(0, run.current.score - HINT_POINTS); setScore(run.current.score); }
    haptic.tap();
  }

  const pointer = {
    onPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
      const code = event.currentTarget.dataset.piece;
      if (!code || event.button !== 0 || run.current.busy || grip.current?.lifted) return;
      grip.current = { id: event.pointerId, code, x: event.clientX, y: event.clientY, touch: event.pointerType !== "mouse", lifted: false, tile: event.currentTarget };
    },
    onPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
      const { current: held } = grip;
      if (!held || held.id !== event.pointerId) return;
      const y = event.clientY - (held.touch ? TOUCH_LIFT : 0);
      if (!held.lifted) {
        // Let go outside the tile: the release never arrived here.
        if (!event.buttons) { grip.current = null; return; }
        const dx = event.clientX - held.x, dy = event.clientY - held.y;
        // Sideways swipes move a tray with more pieces than fit; the browser takes those over.
        if (Math.hypot(dx, dy) < 7 || (held.touch && swipes && Math.abs(dx) > Math.abs(dy))) return;
        held.lifted = true;
        held.tile.setPointerCapture(event.pointerId);
        lift(held.code, event.clientX, y);
      }
      flyX.set(event.clientX); flyY.set(y);
    },
    onPointerUp(event: React.PointerEvent<HTMLButtonElement>) {
      const { current: held } = grip;
      if (!held || held.id !== event.pointerId) return;
      grip.current = null;
      if (!held.lifted) return;
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 0);
      const board = boardRef.current?.getBoundingClientRect(), x = event.clientX, y = event.clientY - (held.touch ? TOUCH_LIFT : 0);
      if (board && x >= board.left && x <= board.right && y >= board.top && y <= board.bottom) void attempt(held.code, [x - board.left, y - board.top], true);
      else void back(held.code);
    },
    onPointerCancel(event: React.PointerEvent<HTMLButtonElement>) {
      const { current: held } = grip;
      if (!held || held.id !== event.pointerId) return;
      grip.current = null;
      if (held.lifted) void back(held.code);
    },
  };

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.jigsaw.name")} onExit={onExit} leave={{ done, total: totalPieces, practice, challenge, onFinish: finish }}>
        <RoundPill current={idx + 1} total={puzzles.length} />
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={totalPieces ? done / totalPieces : 0} />
      <NumberKeys active={!complete} onNumber={(index) => { const piece = remaining[index]; if (piece) choose(piece.cca3, true); }} />

      <div className="map-stage">
        <div className="area-head">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <FlagImage key={anchor.cca3} code={anchor.flag} className="prompt-in w-14 shrink-0 shadow-md lg:w-20" />
            <div className="min-w-0 flex-1">
              <h2 className="text-balance font-display text-[24px] font-bold leading-none lg:text-3xl">{de ? `Rund um ${name(anchor)}` : `Around ${name(anchor)}`}</h2>
              <p role="status" aria-live="polite" className={cn("mt-1 line-clamp-2 min-h-9 text-sm leading-tight lg:min-h-0", missed && !hint ? "font-semibold text-danger" : "text-muted-foreground")}>
                {hint ? (difficulty === "easy" ? (de ? "Der richtige Platz leuchtet." : "The right place is lit up.") : de ? `Such ${t(`jigsaw.sector.${hint.sector}`)} von ${name(anchor)}.` : `Look ${t(`jigsaw.sector.${hint.sector}`)} of ${name(anchor)}.`)
                  : missed ? (de ? `${label(missed)} gehört nicht dorthin.` : `${label(missed)} does not go there.`)
                    : complete ? (de ? `${allOf} sitzen.` : `${allOf} are in place.`)
                      : active ? (namedPieces ? (de ? `Tippe auf den Platz von ${name(active)}.` : `Tap the place of ${name(active)}.`) : de ? "Tippe auf den Platz dieses Teils." : "Tap the place of this piece.")
                        : de ? `Noch ${remaining.length} ${remaining.length === 1 ? "Teil" : "Teile"}. Zieh ${remaining.length === 1 ? "es an seinen" : "sie an ihren"} Platz.` : `${remaining.length} ${remaining.length === 1 ? "piece" : "pieces"} left. Drag ${remaining.length === 1 ? "it" : "them"} into place.`}
              </p>
            </div>
          </div>
        </div>

        <div
          ref={(element) => { frame(element); boardRef.current = element; }}
          className="area-map map-sea touch-manipulation outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring"
          role="application" tabIndex={0}
          aria-label={active ? (namedPieces ? t("jigsaw.boardActive", { country: name(active) }) : t("jigsaw.boardActiveUnnamed")) : t("jigsaw.boardLabel")}
          onClick={(event) => {
            if (!selected) return;
            const rect = event.currentTarget.getBoundingClientRect();
            void attempt(selected, [event.clientX - rect.left, event.clientY - rect.top], false);
          }}
          onKeyDown={(event) => {
            if (!active || !view) return;
            const step = event.shiftKey ? 6 : 18, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
            const at = cursor ?? [view.width / 2, view.height / 2];
            if (move) setCursor([Math.max(6, Math.min(view.width - 6, at[0] + move[0])), Math.max(6, Math.min(view.height - 6, at[1] + move[1]))]);
            else if (event.key === "Enter" || event.key === " ") void attempt(active.cca3, at as Spot, false);
            else if (event.key === "Escape") { setSelected(null); setCursor(null); } else return;
            event.preventDefault();
          }}
        >
          {view && <div key={anchor.cca3} className="prompt-in absolute inset-0"><JigsawBoard view={view} anchor={anchor} neighbours={neighbors} placed={placed} latest={latest} difficulty={difficulty} complete={complete} hint={hint?.sector ?? null} hintCode={hint?.code ?? null} miss={missAt} cursor={active ? cursor : null} /></div>}
          {misses >= HINT_AFTER && active && !hint && (
            <Button variant="secondary" size="sm" className="tile-pop absolute bottom-3 right-3 h-11 bg-card px-3.5 shadow-lg" onClick={(event) => { event.stopPropagation(); showHint(); }} onKeyDown={(event) => event.stopPropagation()}>
              <Lightbulb className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" aria-hidden />{de ? "Tipp" : "Hint"}{!practice && <span className="font-medium text-muted-foreground">−{HINT_POINTS}</span>}
            </Button>
          )}
        </div>

        <div className="area-panel relative !px-0 lg:!px-7">
          <div ref={trayRef} role="group" aria-label={t("jigsaw.pieceTray")} className={cn("-my-1.5 flex min-h-[8.1rem] justify-center-safe gap-2 overflow-x-auto overscroll-x-contain px-4 py-2 [scrollbar-width:none] lg:my-0 lg:grid lg:content-start lg:justify-stretch lg:gap-2.5 lg:overflow-visible lg:px-0.5", closed && "lg:hidden", neighbors.length > 4 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
            {view && neighbors.map((country) => {
              const whole = view.whole(String(country.ccn3)), out = placed.has(country.cca3);
              if (!whole || out) return null;
              const chosen = selected === country.cca3;
              return (
                <button
                  key={country.cca3} type="button" data-piece={country.cca3} aria-pressed={chosen} aria-label={namedPieces ? t("jigsaw.selectPiece", { country: name(country) }) : `${t("jigsaw.unnamedPiece")} ${neighbors.indexOf(country) + 1}`}
                  {...pointer}
                  onClick={(event) => { if (suppressClick.current) return; choose(country.cca3, event.detail === 0); }}
                  className={cn("group relative flex w-[6.7rem] shrink-0 cursor-grab select-none flex-col items-center justify-center gap-1.5 rounded-2xl border-2 bg-card px-1.5 py-2 shadow-[0_1px_2px_oklch(0.2_0.02_255/.08),0_5px_14px_-8px_oklch(0.2_0.02_255/.28)] transition-[border-color,opacity,transform] active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:shadow-none lg:min-h-28 lg:w-auto lg:touch-none", swipes ? "touch-pan-x" : "touch-none", chosen ? "-translate-y-1 border-primary bg-primary/10" : "border-transparent hover:border-primary/50 dark:border-border", lifted === country.cca3 && "opacity-25")}
                >
                  <span className="absolute left-1.5 top-1.5"><KeyHint index={remaining.indexOf(country)} /></span>
                  <PieceThumb shape={whole} flag={country.flag} tint={tintOf(country)} className="h-[3.7rem] w-[5rem] lg:h-16" />
                  {namedPieces && <span className="line-clamp-2 w-full hyphens-auto break-words text-center text-[12.5px] font-bold leading-[1.1]">{name(country)}</span>}
                </button>
              );
            })}
          </div>
          {closed && (
            <div className="absolute inset-x-0 bottom-0 px-4 lg:static lg:px-0">
              <AnswerDock key={anchor.cca3} good title={de ? "Nachbarschaft komplett!" : "Neighbourhood complete!"} points={closed.earned} last={last} onNext={next}>
                <ul className="flex flex-wrap gap-1.5" aria-label={neighbors.map(name).join(", ")}>{neighbors.map((country) => <li key={country.cca3}><FlagImage code={country.flag} className={cn("w-8 rounded-[3px]", closed.missed.has(country.cca3) && "ring-2 ring-amber-500")} /></li>)}</ul>
              </AnswerDock>
            </div>
          )}
        </div>
      </div>

      {lifted && view && (() => {
        const country = byCode(lifted), whole = country && view.whole(String(country.ccn3));
        if (!country || !whole) return null;
        const [cx, cy] = middleOf(whole.box);
        return (
          <motion.div aria-hidden style={{ x: flyX, y: flyY, scale: flyScale }} className="pointer-events-none fixed left-0 top-0 z-[80] h-0 w-0 will-change-transform [filter:drop-shadow(0_9px_10px_rgb(10_20_40/.4))]">
            <svg width={1} height={1} className="absolute overflow-visible"><g transform={`translate(${-cx},${-cy})`}><PieceShape shape={whole} flag={country.flag} tint={tintOf(country)} /></g></svg>
          </motion.div>
        );
      })()}
    </div>
  );
}

/** Number keys as their own part: the game returns early while the map loads. */
function NumberKeys({ onNumber, active }: { onNumber: (index: number) => void; active: boolean }) {
  useNumberKeys(onNumber, active);
  return null;
}

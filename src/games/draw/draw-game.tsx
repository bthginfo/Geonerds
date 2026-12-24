"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Eraser, Eye, Undo2 } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { FlagImage } from "@/components/flag-image";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { countryName, poolForDifficulty } from "@/data/countries";
import type { Spot } from "@/games/jigsaw/region";
import { useWorld } from "@/games/jigsaw/region-map";
import { capitalLabel } from "@/games/aliases";
import { GameLoadState } from "@/games/load-state";
import { pickFresh } from "@/games/recent";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { shapeOverlap, type Point } from "@/lib/draw-score";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { scoreForDrawing } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import type { Country, Difficulty, Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DrawingSheet, REVEAL } from "./sheet";
import { drawable, needsDetail, sheetView, type SheetView } from "./sheet-view";
import { addStroke, BLANK, lengthOf, penPath, remarkOn, SHEET, type Direction, type Remark, type Sketch } from "./sketch";

/** From here on the shape counts as recognised. */
const GOOD = 0.5;
/** A stray tap or a resting palm draws nothing. */
const MIN_STROKE = 7;
const MIN_LINE = 60;
const WHERE = {
  de: ["im Norden", "im Nordosten", "im Osten", "im Südosten", "im Süden", "im Südwesten", "im Westen", "im Nordwesten"],
  en: ["in the north", "in the north-east", "in the east", "in the south-east", "in the south", "in the south-west", "in the west", "in the north-west"],
};

const codeOf = (country: Country) => country.cca3;

export function DrawGame({ difficulty, roundCount, practice, seed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const { world, failed } = useWorld();
  const [base] = useState(() => seed ?? newRunSeed());
  const dealt = useMemo(() => {
    if (!world) return [];
    const pool = drawable(world, poolForDifficulty(difficulty, { requireGeometry: true }));
    return pickFresh(pool, codeOf, roundCount || pool.length, createSeededRandom(`${base}:draw`), recent);
  }, [world, difficulty, roundCount, base, recent]);
  const rounds = usePracticeRounds(dealt, codeOf);
  // The detailed map takes a moment to arrive, so the run opens with a country that does without.
  const targets = useMemo(() => {
    const first = world ? rounds.findIndex((country) => !needsDetail(world, country)) : 0;
    return first > 0 ? [rounds[first], ...rounds.filter((_, index) => index !== first)] : rounds;
  }, [world, rounds]);
  const detail = useMemo(() => !!world && targets.some((country) => needsDetail(world, country)), [world, targets]);
  const { world: fine, failed: coarseOnly } = useWorld("10m", detail);
  const ready = (country: Country | undefined) => !!world && (!country || !needsDetail(world, country) || !!fine || coarseOnly);

  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [settled, setSettled] = useState(0);
  const run = useRef({ started: 0, score: 0, streak: 0, best: 0, correct: 0, finished: false, review: [] as ReviewItem[], hits: [] as string[] });
  useEffect(() => { if (world && !run.current.started) run.current.started = Date.now(); }, [world]);

  const target = targets[idx] as Country | undefined;
  const [sheets] = useState(() => new Map<string, SheetView | null>());
  const sheetOf = (country: Country) => {
    if (!sheets.has(country.cca3)) sheets.set(country.cca3, sheetView(world!, country, difficulty, fine));
    return sheets.get(country.cca3);
  };
  const sheet = target && ready(target) ? sheetOf(target) : null;

  function finish() {
    const { current: state } = run;
    if (state.finished) return;
    state.finished = true;
    onFinish({
      score: state.score, correct: state.correct, total: Math.max(1, state.review.length), bestStreak: state.best, durationMs: Date.now() - (state.started || Date.now()),
      mode: "draw", countryHits: state.hits, review: state.review, marks: state.review.map((item) => item.good),
    });
  }

  /** Books the drawing; the bar above shows it once the reveal is over. `overlap` is null when the player asked for the outline. */
  function settle(country: Country, overlap: number | null): number {
    const { current: state } = run;
    const de = locale === "de", good = overlap !== null && overlap >= GOOD, percent = Math.round((overlap ?? 0) * 100);
    const points = practice || overlap === null ? 0 : scoreForDrawing(overlap, difficulty);
    state.score += points;
    state.streak = good ? state.streak + 1 : 0;
    state.best = Math.max(state.best, state.streak);
    if (good) { state.correct += 1; state.hits.push(country.cca3); }
    const match = de ? `${percent} % getroffen` : `${percent}% matched`;
    state.review.push({
      key: country.cca3, good, answer: countryName(country, locale), flag: country.flag,
      ...(good ? { subject: match } : { picked: overlap === null ? (de ? "Umriss aufgedeckt" : "outline revealed") : match }),
    });
    // The next sheet is ready before the player asks for it.
    const next = targets[idx + 1];
    if (next && ready(next)) setTimeout(() => { if (!run.current.finished) sheetOf(next); }, REVEAL.dock + 250);
    return points;
  }

  if (!target || !sheet) return <GameLoadState onExit={onExit} failed={failed} empty={!!world && !targets.length} />;
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.draw.name")} onExit={onExit} leave={{ done: settled, total: targets.length, practice, challenge, onFinish: finish }}>
        <RoundPill current={idx + 1} total={targets.length} />
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={settled / targets.length} />
      <DrawRound
        key={target.cca3} sheet={sheet} difficulty={difficulty} first={idx === 0} last={idx + 1 >= targets.length} streak={streak}
        onSettled={(overlap) => settle(target, overlap)}
        onShown={() => { setScore(run.current.score); setStreak(run.current.streak); setSettled(run.current.review.length); }}
        onNext={() => { if (idx + 1 >= targets.length) finish(); else setIdx(idx + 1); }}
      />
    </div>
  );
}

interface Result { overlap: number | null; points: number; remark: Remark }

function DrawRound({ sheet, difficulty, first, last, streak, onSettled, onShown, onNext }: {
  sheet: SheetView; difficulty: Difficulty; first: boolean; last: boolean; streak: number; onSettled: (overlap: number | null) => number; onShown: () => void; onNext: () => void;
}) {
  const { locale } = useT();
  const de = locale === "de", { country } = sheet, name = countryName(country, locale);
  const [sketch, setSketch] = useState<Sketch>(BLANK);
  const [past, setPast] = useState<Sketch[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [showDock, setShowDock] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [cursor, setCursor] = useState<{ at: Point; down: boolean } | null>(null);
  const live = useRef<SVGPathElement>(null);
  const pen = useRef<{ id: number; points: Point[] } | null>(null);
  const gone = useRef(false);
  const { schedule } = useGameTimeouts();

  const enough = sketch.points.length > 2 && lengthOf(sketch.points) >= MIN_LINE;
  const capital = useCapital(sheet, locale, difficulty !== "hard" || !!result);

  function trace(points: readonly Point[]) { live.current?.setAttribute("d", penPath(points)); }

  /** Puts the finished stroke on the paper. */
  function commit(points: Point[]) {
    trace([]);
    if (lengthOf(points) < MIN_STROKE) return;
    const next = addStroke(sketch, points);
    if (next.points === sketch.points) return;
    if (next.closed && !sketch.closed) haptic.tap();
    setPast((old) => [...old, sketch]);
    setSketch(next);
  }

  function undo() {
    const before = past.at(-1);
    if (!before || result || pen.current) return;
    setSketch(before); setPast(past.slice(0, -1));
  }

  function settle(overlap: number | null) {
    if (result) return;
    pen.current = null; trace([]); setCursor(null);
    const good = overlap !== null && overlap >= GOOD, goal = Math.round((overlap ?? 0) * 100);
    setResult({ overlap, points: onSettled(overlap), remark: overlap === null ? {} : remarkOn(sheet.ring, sketch.points) });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reply = () => { onShown(); if (overlap === null) return; if (good) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); } };
    if (still) { reply(); if (overlap !== null) setPercent(goal); setShowDock(true); return; }
    sound.tick();
    if (overlap !== null) {
      // The number climbs while the common part turns green.
      const steps = 14;
      for (let step = 0; step <= steps; step++) schedule(() => setPercent(Math.round(goal * (1 - (1 - step / steps) ** 2))), REVEAL.fill * 1000 - 150 + step * 38);
    }
    schedule(reply, REVEAL.fill * 1000 + 250);
    schedule(() => setShowDock(true), overlap === null ? 1000 : REVEAL.dock + 150);
  }
  const done = () => { if (enough && !pen.current) settle(shapeOverlap(sheet.ring, sketch.points as Point[])); };

  const act = useRef({ done, undo });
  useEffect(() => { act.current = { done, undo }; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); act.current.undo(); }
      else if (event.key === "Enter" && !(event.target as HTMLElement).closest("button, a, input")) { event.preventDefault(); act.current.done(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const place = (event: { clientX: number; clientY: number }, rect: DOMRect): Point => [((event.clientX - rect.left) / rect.width) * SHEET, ((event.clientY - rect.top) / rect.height) * SHEET];
  const events = {
    onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
      // A second finger or a resting palm must not take over the line.
      if (result || pen.current || (event.pointerType === "mouse" && event.button !== 0)) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setCursor(null);
      pen.current = { id: event.pointerId, points: [place(event, event.currentTarget.getBoundingClientRect())] };
    },
    onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
      const { current: held } = pen;
      if (!held || held.id !== event.pointerId) return;
      const rect = event.currentTarget.getBoundingClientRect(), all = event.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const move of all.length ? all : [event]) {
        const [x, y] = place(move, rect), last = held.points[held.points.length - 1];
        // The pen follows the hand a little behind: that takes the tremor out of the line.
        const next: Point = [last[0] + (x - last[0]) * 0.62, last[1] + (y - last[1]) * 0.62];
        if (Math.hypot(next[0] - last[0], next[1] - last[1]) >= 0.8) held.points.push([Math.max(0, Math.min(SHEET, next[0])), Math.max(0, Math.min(SHEET, next[1]))]);
      }
      trace(held.points);
    },
    onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
      const { current: held } = pen;
      if (!held || held.id !== event.pointerId) return;
      pen.current = null;
      if (event.type !== "pointercancel" && held.points.length > 1) held.points.push(place(event, event.currentTarget.getBoundingClientRect()));
      commit(held.points);
    },
    onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
      if (result) return;
      const step = event.shiftKey ? 3 : 10, by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      const from = cursor ?? { at: [SHEET / 2, 60] as Point, down: false };
      if (by) {
        const at: Point = [Math.max(4, Math.min(SHEET - 4, from.at[0] + by[0])), Math.max(4, Math.min(SHEET - 4, from.at[1] + by[1]))];
        if (from.down && pen.current) { pen.current.points.push(at); trace(pen.current.points); }
        setCursor({ at, down: from.down });
      } else if (event.key === " ") {
        if (from.down && pen.current) { const { points } = pen.current; pen.current = null; commit(points); } else pen.current = { id: -1, points: [from.at] };
        setCursor({ at: from.at, down: !from.down });
      } else return;
      event.preventDefault();
    },
  };

  const line = sketch.closed ? (de ? "Etwas passt nicht? Zeichne die Stelle einfach neu." : "Something off? Just draw over that part.")
    : sketch.points.length ? (de ? "Du kannst jederzeit absetzen und weiterzeichnen." : "You can lift the pen and go on at any time.")
      : `${de ? "Zeichne den Umriss." : "Draw the outline."}${sheet.mainlandOnly ? (de ? " Es zählt nur die größte Landfläche." : " Only the largest land area counts.") : first ? (de ? " Größe und Lage sind egal, die Form zählt." : " Size and position do not matter, only the shape.") : ""}`;
  const good = !!result && result.overlap !== null && result.overlap >= GOOD, match = Math.round((result?.overlap ?? 0) * 100);
  return (
    <div className="play-stage gap-y-2.5 max-lg:h-[calc(100dvh-3.6rem)] lg:!grid-cols-[minmax(0,1.32fr)_minmax(21rem,1fr)] lg:grid-rows-[auto_auto] lg:!content-center lg:!gap-y-6">
      <header className="flex min-h-9 items-center gap-3 lg:min-h-12 lg:col-start-2 lg:row-start-1 lg:self-end">
        <FlagImage code={country.flag} className="prompt-in w-13 shrink-0 shadow-md lg:w-24" />
        <h2 className={cn("min-w-0 flex-1 text-balance font-display font-bold", name.length > 20 ? "text-[22px] lg:text-[34px]" : "text-[27px] lg:text-[42px]", "leading-none lg:leading-none")}>{name}</h2>
        {/* Room for the result from the start: the name must not break anew when it appears. */}
        <p aria-hidden className={cn("w-[5.1rem] shrink-0 text-right font-display text-[34px] font-bold leading-none tabular-nums lg:w-28 lg:text-[46px]", (percent ?? 0) >= GOOD * 100 ? "text-success" : "text-foreground")}>{percent !== null && <span className="tile-pop inline-block">{de ? `${percent}\u00a0%` : `${percent}%`}</span>}</p>
      </header>

      <div className="play-picture lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:!h-[min(calc(100dvh-8.5rem),36rem)]">
        <DrawingSheet
          {...events} onPointerCancel={events.onPointerUp} role="application" tabIndex={0}
          aria-label={de ? `Zeichenblatt für ${name}. Pfeiltasten bewegen den Stift, die Leertaste setzt ihn auf und ab, Enter gibt ab.` : `Drawing sheet for ${name}. Arrow keys move the pen, space puts it down and lifts it, Enter hands in.`}
          sheet={sheet} difficulty={difficulty} capital={capital} sketch={sketch} live={live} cursor={cursor} result={result ? (result.overlap === null ? "shown" : "drawn") : null}
          className="w-[min(100cqw,100cqh)]"
        />
      </div>

      <div className="grid min-h-[11.2rem] shrink-0 items-end lg:self-start lg:col-start-2 lg:row-start-2 lg:min-h-[13rem] lg:items-start [&>*]:[grid-area:1/1]">
        <div className={cn("flex h-full flex-col justify-between lg:h-auto lg:gap-4", result && "invisible")}>
          <p role="status" className="grid min-h-10 flex-1 place-items-center text-balance text-center text-[15px] leading-tight text-muted-foreground lg:min-h-12 lg:place-items-start lg:text-left lg:text-lg lg:leading-snug">{line}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="icon" className="h-14 w-14 shrink-0 bg-card" onClick={undo} disabled={!past.length} aria-label={de ? "Letzten Strich zurücknehmen" : "Undo last stroke"} title={de ? "Letzten Strich zurücknehmen" : "Undo last stroke"}><Undo2 className="h-6 w-6" aria-hidden /></Button>
            <Button variant="secondary" size="icon" className="h-14 w-14 shrink-0 bg-card" onClick={() => { setPast([...past, sketch]); setSketch(BLANK); }} disabled={!sketch.points.length} aria-label={de ? "Alles löschen" : "Clear everything"} title={de ? "Alles löschen" : "Clear everything"}><Eraser className="h-6 w-6" aria-hidden /></Button>
            <Button size="lg" className="h-14 flex-1" onClick={done} disabled={!enough}><Check className="h-5 w-5" aria-hidden />{de ? "Fertig" : "Done"}</Button>
          </div>
          <Button variant="ghost" className="mt-1 h-11 w-full text-muted-foreground" onClick={() => settle(null)}><Eye className="h-4.5 w-4.5" aria-hidden />{de ? "Umriss zeigen, ohne Punkte" : "Show the outline, no points"}</Button>
        </div>
        {showDock && result && (
          <AnswerDock
            good={good} title={result.overlap === null ? (de ? "Umriss aufgedeckt" : "Outline revealed") : de ? `${match} % getroffen` : `${match}% matched`}
            points={result.points} streak={streak} last={last} className="self-end"
            onNext={() => { if (gone.current) return; gone.current = true; onNext(); }}
          >
            <p><span className="font-semibold text-foreground">{remarkText(result, de)}</span> {de ? `Von Nord nach Süd sind es rund ${rounded(sheet.northSouthKm, locale)}.` : `It is about ${rounded(sheet.northSouthKm, locale)} from north to south.`}</p>
          </AnswerDock>
        )}
      </div>
    </div>
  );
}

/** The unit stays on the same line as the number. */
const rounded = (km: number, locale: string) => `${new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(km)}\u00a0km`;

function remarkText({ overlap, remark }: Result, de: boolean): string {
  if (overlap === null) return de ? "Merk dir die Form für das nächste Mal." : "Remember the shape for next time.";
  if (overlap >= 0.88) return de ? "Fast deckungsgleich!" : "Almost a perfect match!";
  if (remark.shape === "narrow") return de ? "Zu schmal geraten." : "Drawn too narrow.";
  if (remark.shape === "wide") return de ? "Zu breit geraten." : "Drawn too wide.";
  const at = (direction: Direction) => WHERE[de ? "de" : "en"][direction], up = (text: string) => text[0].toUpperCase() + text.slice(1);
  const { missing, extra } = remark;
  if (missing !== undefined && extra !== undefined) return de ? `${up(at(missing))} fehlt ein Stück, ${at(extra)} ist es zu viel.` : `A piece is missing ${at(missing)}, there is too much ${at(extra)}.`;
  if (missing !== undefined) return de ? `${up(at(missing))} fehlt ein Stück.` : `A piece is missing ${at(missing)}.`;
  if (extra !== undefined) return de ? `${up(at(extra))} ist es zu viel.` : `There is too much ${at(extra)}.`;
  return overlap >= 0.75 ? (de ? "Die Form sitzt." : "The shape is right.") : de ? "Der grüne Teil stimmt." : "The green part is right.";
}

let capitals: Promise<Map<string, Spot>> | null = null;
/** Position and name of the capital, if this level shows it. */
function useCapital(sheet: SheetView, locale: Locale, wanted: boolean): { at: Point; name: string } | null {
  const [places, setPlaces] = useState<Map<string, Spot> | null>(null);
  useEffect(() => {
    let active = true;
    capitals ??= fetch("/geo/capitals.json").then((response) => response.json()).then((list: { code: string; lat: number; lng: number }[]) => new Map(list.map((entry): [string, Spot] => [entry.code, [entry.lng, entry.lat]])));
    // Without them the game simply shows no dot.
    capitals.then((map) => { if (active) setPlaces(map); }).catch(() => { capitals = null; });
    return () => { active = false; };
  }, []);
  const spot = places?.get(sheet.country.cca3), at = spot && sheet.view.project(spot), name = capitalLabel(sheet.country, locale);
  return wanted && at && name ? { at, name } : null;
}

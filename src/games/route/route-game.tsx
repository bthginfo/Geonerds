"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CornerDownLeft, Lightbulb } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { WorldMap } from "@/components/map/world-map";
import { FlagImage } from "@/components/flag-image";
import { KeyHint, tileClass, useNumberKeys } from "@/components/game/answers";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { ReviewItem } from "@/components/game/review";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Compass } from "@/components/map/compass";
import { Button } from "@/components/ui/button";
import { COUNTRIES, poolForDifficulty, countryName, getCountryByCcn3 } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { generateRouteRounds, ccn3Neighbors } from "./graph";
import { matchAnswer } from "@/lib/fuzzy";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import type { Country } from "@/lib/types";
import { sample, shuffle, cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { GameLoadState } from "@/games/load-state";
import { createSeededRandom } from "@/lib/random";
import { useGameTimeouts } from "@/games/use-game-timeouts";

const flagOf = (ccn3: string) => getCountryByCcn3(ccn3)?.flag;
const NONE_FOUND = new Set<string>();
const STEP_POINTS = 60;
const WRONG_PENALTY = 15;

const PER_ROUTE_MS = 25000;

export function RouteGame({ difficulty, mode, roundCount, timed, scope, seed, practice, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";

  const all = useMemo(() => {
    const pool = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
    // Longer routes on the harder tiers so it isn't only quick 2-step hops.
    const [min, max] = difficulty === "easy" ? [2, 4] : difficulty === "hard" ? [5, 9] : [3, 6];
    return generateRouteRounds(pool, min, max, roundCount || 10, seed ? createSeededRandom(seed) : Math.random);
  }, [difficulty, roundCount, scope, seed]);
  const rounds = usePracticeRounds(all, (round) => `${round.a.cca3}-${round.b.cca3}`);

  const total = rounds.length;
  const budget = total * PER_ROUTE_MS;
  const [idx, setIdx] = useState(0);
  const [path, setPath] = useState<string[]>(() => (rounds[0] ? [String(rounds[0].a.ccn3)] : []));
  const [done, setDone] = useState(false);
  const [input, setInput] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);
  /** What the last step meant; shown on the map, so that nothing below it moves. */
  const [note, setNote] = useState<{ id: number; tone: "wrong" | "detour" | "moved"; text: string } | null>(null);
  const say = (tone: "wrong" | "detour" | "moved", text: string) => setNote((old) => ({ id: (old?.id ?? 0) + 1, tone, text }));
  /** Options already ruled out at this step. */
  const [tried, setTried] = useState<ReadonlySet<string>>(NONE_FOUND);
  const { schedule, clearTimers } = useGameTimeouts();
  /** Slips on the current route: a wrong country or a step that had to be shown. */
  const [slips, setSlips] = useState(0);
  const [roundPoints, setRoundPoints] = useState(0);
  const reviewRef = useRef<ReviewItem[]>([]);

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const attemptsRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const stepLockRef = useRef(false);
  const nextLockRef = useRef(false);
  const hitsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => {
      const left = budget - (Date.now() - startRef.current);
      if (left <= 0) {
        clearInterval(id);
        setTimeLeft(0);
        doFinish();
      } else setTimeLeft(left);
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed]);

  const round = rounds[idx];
  const bId = round ? String(round.b.ccn3) : "";
  const current = path[path.length - 1];
  useEffect(() => { stepLockRef.current = false; setTried(NONE_FOUND); }, [current, idx]);
  useEffect(() => { nextLockRef.current = false; }, [idx]);
  const curDist = round ? round.dist.get(current) ?? 0 : 0;

  // Progressing neighbours (one step closer to the destination).
  const nextSteps = useMemo(() => {
    if (!round) return [] as string[];
    return [...ccn3Neighbors(current)].filter((n) => !path.includes(n) && (round.dist.get(n) ?? 99) === curDist - 1);
  }, [round, current, path, curDist]);

  const options = useMemo(() => {
    if (mode !== "choice" || done || !round) return [] as string[];
    const random = seed ? createSeededRandom(`${seed}:options:${idx}:${current}`) : Math.random;
    const correct = nextSteps.slice(0, 2);
    const pool = COUNTRIES.filter(
      (c) => c.ccn3 && String(c.ccn3) !== current && !correct.includes(String(c.ccn3)) && !path.includes(String(c.ccn3))
    );
    // Beyond Easy, wrong options come from the same part of the world: Japan is no choice when leaving Austria.
    // Running challenges keep their original deal, so both players see the same options.
    const region = getCountryByCcn3(current)?.region;
    const nearby = challenge || difficulty === "easy" ? pool : pool.filter((c) => c.region === region && !ccn3Neighbors(current).has(String(c.ccn3)));
    // An even number fills the two columns on a phone.
    const count = challenge ? 5 : difficulty === "easy" ? 4 : 6;
    const distractors = sample((nearby.length >= count ? nearby : pool).map((c) => String(c.ccn3)), Math.max(0, count - correct.length), random);
    return shuffle([...correct, ...distractors], random);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, done, idx, current, seed]);

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: Math.max(1, attemptsRef.current, correctRef.current),
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode,
      countryHits: hitsRef.current,
      review: reviewRef.current,
    });
  }

  function arrive(clean: boolean) {
    setDone(true);
    const target = getCountryByCcn3(bId);
    if (round && target) reviewRef.current.push({ key: `${round.a.cca3}-${round.b.cca3}`, good: clean, answer: `${countryName(round.a, locale)} – ${countryName(round.b, locale)}`, flag: target.flag, subject: t("route.steps", { n: round.optimal }) });
  }

  function advance(ccn3: string) {
    if (finishedRef.current || stepLockRef.current) return;
    stepLockRef.current = true;
    sound.correct();
    attemptsRef.current += 1;
    correctRef.current += 1;
    const country = getCountryByCcn3(ccn3);
    if (country) say("moved", de ? `Weiter nach ${countryName(country, locale)}.` : `On to ${countryName(country, locale)}.`);
    if (country) hitsRef.current.push(country.cca3);
    const earned = Math.round(STEP_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
    scoreRef.current += earned;
    setScore((s) => s + earned);
    setRoundPoints((points) => points + earned);
    const ns = streak + 1;
    bestRef.current = Math.max(bestRef.current, ns);
    setStreak(ns);
    const np = [...path, ccn3];
    setPath(np);
    if (ccn3 === bId) arrive(slips === 0);
  }

  function wrong(country: Country) {
    const here = getCountryByCcn3(current), names = [here ? countryName(here, locale) : "", countryName(country, locale)] as const;
    sound.wrong();
    attemptsRef.current += 1;
    setStreak(0);
    setSlips((count) => count + 1);
    say("wrong", de ? `${names[1]} grenzt nicht an ${names[0]}.` : `${names[1]} does not border ${names[0]}.`);
    if (practice) return;
    scoreRef.current = Math.max(0, scoreRef.current - WRONG_PENALTY);
    setScore((s) => Math.max(0, s - WRONG_PENALTY));
    setRoundPoints((points) => points - WRONG_PENALTY);
  }

  /** A true neighbour that only makes the route longer is explained, not punished. */
  function detour(ccn3: string) {
    const country = getCountryByCcn3(ccn3);
    const name = country ? countryName(country, locale) : "";
    sound.tick();
    say("detour", de ? `${name} grenzt an, ist aber ein Umweg. Kein Abzug.` : `${name} is a neighbour, but a detour. No penalty.`);
  }

  function pickStep(ccn3: string) {
    if (finishedRef.current || stepLockRef.current || done || tried.has(ccn3)) return;
    if (!nextSteps.includes(ccn3)) setTried((old) => new Set(old).add(ccn3));
    if (!nextSteps.includes(ccn3) && ccn3Neighbors(current).has(ccn3)) { detour(ccn3); return; }
    if (nextSteps.includes(ccn3)) advance(ccn3);
    else {
      wrong(getCountryByCcn3(ccn3)!);
      setFlash(ccn3);
      schedule(() => setFlash((f) => (f === ccn3 ? null : f)), 400);
    }
  }

  function submitTyped() {
    if (finishedRef.current || stepLockRef.current || done || !input.trim()) return;
    const matches = (n: string) => {
      const c = getCountryByCcn3(n);
      return c && matchAnswer(input, countryAccepted(c)).status === "correct";
    };
    const hit = nextSteps.find(matches);
    const other = hit ? undefined : [...ccn3Neighbors(current)].find(matches);
    setInput("");
    if (hit) { advance(hit); return; }
    if (other) { detour(other); return; }
    // Only a real country costs points, a slip of the keyboard does not.
    const named = COUNTRIES.find((c) => c.ccn3 && matchAnswer(input, countryAccepted(c)).status === "correct");
    if (!named) { sound.tick(); say("detour", de ? "Kein Land mit diesem Namen gefunden. Kein Abzug." : "No country with that name. No penalty."); }
    else {
      wrong(named);
      setShake(true);
      schedule(() => setShake(false), 400);
    }
  }

  function hint() {
    if (finishedRef.current || stepLockRef.current || done || nextSteps.length === 0) return;
    stepLockRef.current = true;
    attemptsRef.current += 1;
    // Reveal a correct next step without points (so you never get stuck).
    sound.tick();
    setStreak(0);
    say("moved", de ? "Der nächste Schritt ist gezeigt, ohne Punkte." : "The next step is shown, without points.");
    const np = [...path, nextSteps[0]];
    setPath(np);
    setSlips((count) => count + 1);
    if (nextSteps[0] === bId) arrive(false);
  }

  function next() {
    if (finishedRef.current || nextLockRef.current || !done) return;
    nextLockRef.current = true;
    if (idx + 1 >= total) {
      doFinish();
      return;
    }
    const ni = idx + 1;
    clearTimers();
    setIdx(ni);
    setPath([String(rounds[ni].a.ccn3)]);
    setDone(false);
    setInput("");
    setNote(null);
    setFlash(null);
    setShake(false);
    setSlips(0);
    setRoundPoints(0);
  }

  useNumberKeys((index) => { const option = options[index]; if (option) pickStep(option); }, mode === "choice" && !done);

  const startId = round ? String(round.a.ccn3) : "";
  const getFill = useCallback((ccn3: string): string | undefined => {
    if (ccn3 === bId) return done ? "fill-emerald-500/80" : "fill-amber-400/90";
    if (ccn3 === current) return "fill-emerald-500/85";
    if (ccn3 === startId || path.includes(ccn3)) return "fill-emerald-500/45";
    return undefined;
  }, [startId, bId, done, current, path]);
  const flagged = useMemo(() => new Set([...path, bId]), [path, bId]);

  if (!round) return <GameLoadState onExit={onExit} empty />;
  const currentCountry = getCountryByCcn3(current)!;

  const stepsLeft = Math.max(0, curDist);
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.route.name")} onExit={onExit} leave={{ done: attemptsRef.current, total, practice, challenge, onFinish: doFinish }}>
        <RoundPill current={idx + 1} total={total} />
        {!practice && <StreakPill value={streak} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 12000} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={(idx + (done ? 1 : (path.length - 1) / Math.max(1, round.optimal))) / total} />

      <div className="map-stage">
        <div className="area-head">
          <h2 key={idx} className="prompt-in mx-auto flex max-w-xl items-center justify-center gap-3 font-display text-lg font-bold leading-tight sm:text-xl lg:flex-col lg:items-start lg:gap-1 lg:text-2xl">
            <span className="flex min-w-0 flex-1 items-center justify-end gap-2 lg:gap-3"><FlagImage code={round.a.flag} alt="" className="w-9 shrink-0 rounded-[4px] lg:w-11" /><span className="min-w-0 hyphens-auto break-words">{countryName(round.a, locale)}</span></span>
            <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground lg:ml-3 lg:rotate-90" aria-label={de ? "nach" : "to"} />
            <span className="flex min-w-0 flex-1 items-center gap-2 lg:gap-3"><FlagImage code={round.b.flag} alt="" className="w-9 shrink-0 rounded-[4px] lg:w-11" /><span className="min-w-0 hyphens-auto break-words">{countryName(round.b, locale)}</span></span>
          </h2>
        </div>

        <div className="area-map map-sea">
          <WorldMap found={flagged} flashCcn3={flash} flashOk={false} flagByCcn3={flagOf} getFill={getFill} fitToCcn3={[...path, bId]} trail={path} />
          <Compass />
          <span className="absolute left-3 top-3 z-10 rounded-full bg-card/90 px-3 py-1 text-sm font-semibold shadow-md backdrop-blur">
            {done ? t("route.steps", { n: path.length - 1 }) : stepsLeft === 1 ? (de ? "Noch 1 Schritt" : "1 step to go") : de ? `Noch ${stepsLeft} Schritte` : `${stepsLeft} steps to go`}
          </span>
          <div role="status" aria-live="polite" className="pointer-events-none absolute bottom-3 left-3 right-16 z-10 flex">
            {note && !done && <span key={note.id} className={note.tone === "moved" ? "sr-only" : cn("rounded-2xl px-3.5 py-2 text-sm font-semibold leading-snug shadow-lg", note.tone === "wrong" ? "animate-shake bg-rose-700 text-white" : "dock-in bg-card text-foreground")}>{note.text}{note.tone === "wrong" && !practice && <span className="block text-[13px] font-medium text-white/90">{de ? `${WRONG_PENALTY} Punkte Abzug` : `${WRONG_PENALTY} points off`}</span>}</span>}
          </div>
        </div>

        <div className="area-panel">
          <div className="mx-auto w-full max-w-xl">
            {done ? (
              <AnswerDock
                key={idx} good title={slips === 0 ? t("route.reached") : de ? "Angekommen" : "Arrived"} points={practice ? 0 : Math.max(0, roundPoints)}
                last={idx + 1 >= total} onNext={next}
              >
                <ol aria-label={de ? "Deine Route" : "Your route"} className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-sm font-semibold text-foreground">
                  {path.map((ccn3, i) => (
                    <li key={ccn3} className="flex items-center gap-1.5">
                      {i > 0 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />}
                      <FlagImage code={flagOf(ccn3)!} alt="" className="w-6 shrink-0 rounded-[3px]" />{countryName(getCountryByCcn3(ccn3)!, locale)}
                    </li>
                  ))}
                </ol>
              </AnswerDock>
            ) : (
              <>
                <div className="mb-2.5 flex min-h-11 items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold leading-tight lg:text-xl">{de ? "Welcher Nachbar von " : "Which neighbour of "}{countryName(currentCountry, locale)}{de ? " kommt jetzt?" : " comes next?"}</p>
                  </div>
                  <Button variant="secondary" size="icon" className="shrink-0 rounded-2xl" onClick={hint} title={t("route.hint")} aria-label={t("route.hint")}><Lightbulb className="h-5 w-5" aria-hidden /></Button>
                </div>
                {mode === "choice" ? (
                  <div role="group" aria-label={de ? "Antworten" : "Answers"} className="grid auto-rows-fr grid-cols-2 gap-2 lg:grid-cols-1">
                    {options.map((ccn3, index) => {
                      const c = getCountryByCcn3(ccn3)!;
                      return (
                        <button key={ccn3} type="button" disabled={tried.has(ccn3)} onClick={() => pickStep(ccn3)} className={cn(tileClass(flash === ccn3 ? "wrong" : tried.has(ccn3) ? "rest" : "open"), "min-h-13 lg:min-h-14")}>
                          <FlagImage code={c.flag} alt="" className={cn("w-8 shrink-0 rounded-[4px]", tried.has(ccn3) && "opacity-50")} />
                          <span className={cn("min-w-0 flex-1 hyphens-auto break-words", tried.has(ccn3) && "line-through")}>{countryName(c, locale)}</span>
                          <KeyHint index={index} />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); submitTyped(); }}>
                    <input
                      value={input} onChange={(e) => setInput(e.target.value)} aria-label={t("type.placeholder")} placeholder={t("type.placeholder")}
                      autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="go" spellCheck={false}
                      className={cn("h-14 min-w-0 flex-1 rounded-2xl border-2 bg-card px-4 text-lg font-semibold outline-none placeholder:font-normal focus:border-primary", shake ? "animate-shake border-danger" : "border-border")}
                    />
                    <Button type="submit" size="lg" className="h-14 rounded-2xl px-4" disabled={!input.trim()} aria-label={t("type.submit")}><CornerDownLeft className="h-5 w-5" aria-hidden /></Button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

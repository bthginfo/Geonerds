"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, CornerDownLeft, Lightbulb } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { WorldMap } from "@/components/map/world-map";
import { FlagImage } from "@/components/flag-image";
import { GameTopBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Compass } from "@/components/map/compass";
import { Button } from "@/components/ui/button";
import { COUNTRIES, poolForDifficulty, countryName, getCountryByCcn3 } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { generateRouteRounds, ccn3Neighbors } from "./graph";
import { matchAnswer } from "@/lib/fuzzy";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { sample, shuffle, cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { GameLoadState } from "@/games/load-state";
import { createSeededRandom } from "@/lib/random";
import { useGameTimeouts } from "@/games/use-game-timeouts";

const NO_FLAG = () => undefined;
const NONE_FOUND = new Set<string>();
const STEP_POINTS = 60;
const WRONG_PENALTY = 15;

const PER_ROUTE_MS = 25000;

export function RouteGame({ difficulty, mode, roundCount, timed, scope, seed, practice, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();

  const rounds = useMemo(() => {
    const pool = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
    // Longer routes on the harder tiers so it isn't only quick 2-step hops.
    const [min, max] = difficulty === "easy" ? [2, 4] : difficulty === "hard" ? [5, 9] : [3, 6];
    return generateRouteRounds(pool, min, max, roundCount || 10, seed ? createSeededRandom(seed) : Math.random);
  }, [difficulty, roundCount, scope, seed]);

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
  const [feedback, setFeedback] = useState("");
  /** Options already ruled out at this step. */
  const [tried, setTried] = useState<ReadonlySet<string>>(NONE_FOUND);
  const { schedule, clearTimers } = useGameTimeouts();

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
    const distractors = sample((nearby.length >= 5 ? nearby : pool).map((c) => String(c.ccn3)), Math.max(0, 5 - correct.length), random);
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
    });
  }

  function advance(ccn3: string) {
    if (finishedRef.current || stepLockRef.current) return;
    stepLockRef.current = true;
    sound.correct();
    attemptsRef.current += 1;
    correctRef.current += 1;
    const country = getCountryByCcn3(ccn3);
    if (country) setFeedback(t("refresh.route.moved", { country: countryName(country, locale) }));
    if (country) hitsRef.current.push(country.cca3);
    const earned = Math.round(STEP_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
    scoreRef.current += earned;
    setScore((s) => s + earned);
    const ns = streak + 1;
    bestRef.current = Math.max(bestRef.current, ns);
    setStreak(ns);
    const np = [...path, ccn3];
    setPath(np);
    if (ccn3 === bId) setDone(true);
  }

  function wrong() {
    sound.wrong();
    attemptsRef.current += 1;
    setStreak(0);
    setFeedback(t("refresh.route.wrong"));
    if (practice) return;
    scoreRef.current = Math.max(0, scoreRef.current - WRONG_PENALTY);
    setScore((s) => Math.max(0, s - WRONG_PENALTY));
  }

  /** A true neighbour that only makes the route longer is explained, not punished. */
  function detour(ccn3: string) {
    const country = getCountryByCcn3(ccn3);
    const name = country ? countryName(country, locale) : "";
    sound.tick();
    setFeedback(locale === "de"
      ? `${name} grenzt an, bringt dich aber nicht näher ans Ziel. Kein Abzug – versuch ein anderes Land.`
      : `${name} is a neighbour, but it takes you no closer. No penalty – try another country.`);
  }

  function pickStep(ccn3: string) {
    if (finishedRef.current || stepLockRef.current || done || tried.has(ccn3)) return;
    if (!nextSteps.includes(ccn3)) setTried((old) => new Set(old).add(ccn3));
    if (!nextSteps.includes(ccn3) && ccn3Neighbors(current).has(ccn3)) { detour(ccn3); return; }
    if (nextSteps.includes(ccn3)) advance(ccn3);
    else {
      wrong();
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
    if (hit) advance(hit);
    else if (other) detour(other);
    else {
      wrong();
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
    setFeedback(t("refresh.route.hinted"));
    const np = [...path, nextSteps[0]];
    setPath(np);
    if (nextSteps[0] === bId) setDone(true);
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
    setFeedback("");
    setFlash(null);
    setShake(false);
  }

  const startId = round ? String(round.a.ccn3) : "";
  const getFill = useCallback((ccn3: string): string | undefined => {
    if (ccn3 === startId) return "fill-blue-500/85";
    if (ccn3 === bId) return done ? "fill-green-500/80" : "fill-amber-500/85";
    if (ccn3 === current) return "fill-emerald-600/90";
    if (path.includes(ccn3)) return "fill-emerald-500/60";
    return undefined;
  }, [startId, bId, done, current, path]);

  if (!round) return <GameLoadState onExit={onExit} empty />;
  const currentCountry = getCountryByCcn3(current)!;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.route.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 12000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>

      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5 text-sm">
        <FlagImage code={round.a.flag} alt="" className="aspect-[4/3] w-7 shrink-0" />
        <span className="font-bold leading-tight">{countryName(round.a, locale)}</span>
        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        <FlagImage code={round.b.flag} alt="" className="aspect-[4/3] w-7 shrink-0" />
        <span className="font-bold leading-tight">{countryName(round.b, locale)}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{t("route.steps", { n: `${path.length - 1}/${round.optimal}` })}</span>
      </div>

      <div className="relative min-h-[200px] flex-1 overflow-hidden bg-sky-50 dark:bg-slate-900/40">
        <WorldMap
          found={NONE_FOUND}
          flashCcn3={flash}
          flashOk={false}
          flagByCcn3={NO_FLAG}
          getFill={getFill}
          fitToCcn3={[...path, bId]}
        />
        <Compass />
      </div>

      <div className="mx-auto w-full max-w-md px-4 py-3">
        {done ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1.5 font-semibold text-success">
              <Check className="h-5 w-5" />
              {t("route.reached")}
            </span>
            <Button className="ml-auto gap-1.5" onClick={next}>
              {idx + 1 >= total ? t("common.continue") : t("common.next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="w-full text-sm leading-relaxed text-muted-foreground">
              {path.map((ccn3) => countryName(getCountryByCcn3(ccn3)!, locale)).join(" → ")}
            </p>
          </motion.div>
        ) : (
          <>
            <div className="mb-2 flex items-center gap-2 text-sm">
              <FlagImage code={currentCountry.flag} alt="" className="aspect-[4/3] w-6 shrink-0" />
              <span className="text-muted-foreground">
                {t("route.from", { from: countryName(currentCountry, locale), to: countryName(round.b, locale) })}
              </span>
            </div>
            {/* Above the answers and with reserved height: the map must not jump on every step. */}
            <p role="status" aria-live="polite" className="mb-2 min-h-8 text-xs font-medium leading-4">{feedback}</p>
            {mode === "choice" ? (
              <div className="grid grid-cols-2 gap-2">
                {options.map((ccn3) => {
                  const c = getCountryByCcn3(ccn3)!;
                  const isFlash = flash === ccn3;
                  return (
                    <button
                      key={ccn3}
                      type="button"
                      disabled={tried.has(ccn3)}
                      onClick={() => pickStep(ccn3)}
                      className={cn(
                        "flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98]",
                        isFlash ? "animate-shake border-danger bg-danger/15" : tried.has(ccn3) ? "border-border bg-muted/40 text-muted-foreground line-through" : "border-border bg-card hover:border-primary/50 hover:bg-muted/50"
                      )}
                    >
                      <FlagImage code={c.flag} alt="" className="aspect-[4/3] w-6 shrink-0" rounded={false} />
                      <span className="min-w-0 break-words">{countryName(c, locale)}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitTyped()}
                  aria-label={t("type.placeholder")}
                  autoComplete="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  placeholder={t("type.placeholder")}
                  className={cn(
                    "h-12 min-w-0 flex-1 rounded-xl border-2 bg-card px-4 text-base outline-none focus:border-primary",
                    shake ? "animate-shake border-danger" : "border-border"
                  )}
                />
                <Button size="lg" className="px-4" disabled={!input.trim()} onClick={submitTyped} aria-label={t("type.submit")}>
                  <CornerDownLeft className="h-5 w-5" />
                </Button>
              </div>
            )}
            <button type="button" onClick={hint} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <Lightbulb className="h-3.5 w-3.5" />
              {t("route.hint")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

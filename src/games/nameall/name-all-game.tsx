"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, CornerDownLeft, Eye, HelpCircle, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { poolForDifficulty, getCountryByCca3, countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { generateThemes } from "./themes";
import { matchAnswer } from "@/lib/fuzzy";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { sample, shuffle, cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { FinishEarly } from "@/games/finish-early";
import { haptic } from "@/lib/haptics";
import { GameLoadState } from "@/games/load-state";
import { createSeededRandom } from "@/lib/random";
import { useGameTimeouts } from "@/games/use-game-timeouts";

const STEP_POINTS = 40;
const WRONG_PENALTY = 20;
const PER_THEME_MS = 25000;

export function NameAllGame({ difficulty, mode, roundCount, timed, practice, seed, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const clickMode = (mode ?? "choice") === "choice";

  const themes = useMemo(() => {
    const count = roundCount === 0 ? Infinity : roundCount;
    return generateThemes(difficulty, locale, count, clickMode ? "choice" : "type", seed ? createSeededRandom(seed) : Math.random);
  }, [difficulty, roundCount, locale, clickMode, seed]);

  const total = themes.length;
  const budget = total * PER_THEME_MS;
  const [timeLeft, setTimeLeft] = useState(budget);
  const [idx, setIdx] = useState(0);
  const [found, setFound] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [input, setInput] = useState("");
  const [shake, setShake] = useState(false);
  /** Wrong picks stay crossed out, so the same mistake cannot cost points twice. */
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState("");
  const { schedule, clearTimers } = useGameTimeouts();

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const idxRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const foundRef = useRef(new Set<string>());
  const nextLockRef = useRef(false);

  useEffect(() => { nextLockRef.current = false; idxRef.current = idx; }, [idx]);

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

  const theme = themes[idx];
  const targetSet = useMemo(() => new Set(theme?.targets ?? []), [theme]);

  // Click-mode chips: targets mixed with plausible distractors.
  const chips = useMemo(() => {
    if (!clickMode || !theme) return [] as string[];
    const random = seed ? createSeededRandom(`${seed}:chips:${idx}`) : Math.random;
    const pool = poolForDifficulty(difficulty).map((c) => c.cca3);
    const distractors = sample(
      pool.filter((c) => !targetSet.has(c)),
      Math.min(10, Math.max(6, theme.targets.length)),
      random
    );
    return shuffle([...theme.targets, ...distractors], random);
  }, [clickMode, idx, difficulty, seed, theme, targetSet]);

  if (!theme) return <GameLoadState onExit={onExit} empty />;
  const remaining = theme.targets.length - found.size;

  function award() {
    const earned = Math.round(STEP_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
    scoreRef.current += earned;
    setScore((s) => s + earned);
    correctRef.current += 1;
    const ns = streak + 1;
    bestRef.current = Math.max(bestRef.current, ns);
    setStreak(ns);
  }
  function penalize() {
    setStreak(0);
    haptic.error();
    setFeedback(locale === "de" ? "Passt nicht zum Thema." : "Doesn't fit this theme.");
    if (practice) return;
    scoreRef.current = Math.max(0, scoreRef.current - WRONG_PENALTY);
    setScore((s) => Math.max(0, s - WRONG_PENALTY));
  }

  function addFound(cca3: string) {
    if (finishedRef.current || revealed || foundRef.current.has(cca3)) return;
    foundRef.current.add(cca3);
    sound.correct();
    haptic.success();
    award();
    hitsRef.current.push(cca3);
    const country = getCountryByCca3(cca3);
    if (country) setFeedback(t("refresh.nameall.found", { country: countryName(country, locale) }));
    setFound((f) => new Set(f).add(cca3));
  }

  function pickChip(cca3: string) {
    if (finishedRef.current || revealed || foundRef.current.has(cca3) || missed.has(cca3)) return;
    if (targetSet.has(cca3)) {
      addFound(cca3);
    } else {
      sound.wrong();
      penalize();
      setMissed((current) => new Set(current).add(cca3));
    }
  }

  function submitTyped() {
    if (finishedRef.current || revealed || !input.trim()) return;
    const matches = (code: string) => {
      const c = getCountryByCca3(code);
      return !!c && matchAnswer(input, countryAccepted(c)).status === "correct";
    };
    const hit = theme.targets.find((code) => !foundRef.current.has(code) && matches(code));
    const already = hit ? undefined : theme.targets.find(matches);
    setInput("");
    if (hit) addFound(hit);
    // Naming a country twice is not a mistake.
    else if (already) setFeedback(locale === "de" ? `${countryName(getCountryByCca3(already)!, locale)} hast du schon.` : `You already have ${countryName(getCountryByCca3(already)!, locale)}.`);
    else {
      sound.wrong();
      penalize();
      setShake(true);
      schedule(() => setShake(false), 400);
    }
  }

  function doFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      // Only sets the player got to see count, also when time runs out or the run ends early.
      total: themes.slice(0, idxRef.current + 1).reduce((sum, entry) => sum + entry.targets.length, 0),
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode: clickMode ? "choice" : "type",
      countryHits: hitsRef.current,
    });
  }

  function next() {
    if (finishedRef.current || nextLockRef.current) return;
    nextLockRef.current = true;
    clearTimers();
    if (foundRef.current.size < theme.targets.length) setStreak(0);
    if (idx + 1 >= total) {
      doFinish();
      return;
    }
    setIdx(idx + 1);
    foundRef.current = new Set();
    setFound(new Set());
    setRevealed(false);
    setInput("");
    setFeedback("");
    setMissed(new Set());
    setShake(false);
  }

  function revealTheme() {
    if (finishedRef.current || revealed) return;
    setRevealed(true);
    setStreak(0);
    setFeedback(t("refresh.nameall.revealed"));
    sound.tick();
  }

  const complete = found.size === theme.targets.length;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.nameall.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 10000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>

      <div className="mx-auto w-full max-w-md px-4 pt-3">
        <ProgressBar value={(idx + found.size / theme.targets.length) / total} />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4">
        <div className="text-center">
          <h1 className="text-balance text-lg font-bold leading-snug">{theme.title}</h1>
          <p className="mt-1 text-sm font-semibold tabular-nums text-primary">{t("nameall.progress", { found: found.size, total: theme.targets.length })}</p>
          <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm text-muted-foreground">
            {feedback || (clickMode && (locale === "de" ? "Tippe alle passenden Länder an." : "Tap every country that fits."))}
          </p>
        </div>

        {clickMode ? (
          <div className="mt-4 flex flex-wrap justify-center gap-2 pb-4">
            {chips.map((code) => {
              const c = getCountryByCca3(code)!;
              const isFound = found.has(code);
              const isMissed = missed.has(code);
              const isRevealed = revealed && targetSet.has(code) && !isFound;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => pickChip(code)}
                  disabled={isFound || isMissed || revealed || complete}
                  className={cn(
                    "inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                    isFound ? "border-success bg-success/15 text-success"
                      : isRevealed ? "border-dashed border-amber-600 bg-amber-500/15 text-foreground"
                      : isMissed ? "animate-shake border-danger/40 bg-danger/10 text-danger line-through"
                      : revealed || complete ? "border-border bg-card opacity-45"
                      : "border-border bg-card hover:border-primary/50 hover:bg-muted/50 active:scale-95"
                  )}
                >
                  <FlagImage code={c.flag} alt="" className="w-5 shrink-0" rounded={false} />
                  <span className="min-w-0 break-words text-left">{countryName(c, locale)}</span>
                  {isFound && <Check className="h-4 w-4 shrink-0" aria-label={t("common.correct")} />}
                  {isMissed && <X className="h-4 w-4 shrink-0" aria-label={t("common.wrong")} />}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="pb-4">
            <div className="mt-3 flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) { e.preventDefault(); submitTyped(); } }}
                disabled={revealed || complete}
                aria-label={t("type.placeholder")}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="words"
                enterKeyHint="done"
                spellCheck={false}
                placeholder={t("type.placeholder")}
                className={cn(
                  "h-12 min-w-0 flex-1 rounded-xl border-2 bg-card px-4 text-base outline-none focus:border-primary disabled:opacity-60",
                  shake ? "animate-shake border-danger" : "border-border"
                )}
              />
              <Button size="lg" className="h-12 px-4" disabled={revealed || complete || !input.trim()} onClick={submitTyped} aria-label={t("type.submit")}>
                <CornerDownLeft className="h-5 w-5" aria-hidden />
              </Button>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {theme.targets.map((code) => {
                const c = getCountryByCca3(code)!;
                const isFound = found.has(code);
                return (
                  <span
                    key={code}
                    className={cn(
                      "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
                      isFound ? "border-success/40 bg-success/10 text-foreground"
                        : revealed ? "border-dashed border-amber-600 bg-amber-500/15 text-foreground"
                        : "border-dashed border-border bg-muted/40"
                    )}
                  >
                    {isFound || revealed ? (
                      <><FlagImage code={c.flag} alt="" className="w-4" rounded={false} />{countryName(c, locale)}</>
                    ) : (
                      <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="sticky bottom-0 mt-auto space-y-1 bg-background/95 pb-4 pt-3 backdrop-blur-sm">
          {complete || revealed ? (
            <>
              <Button className="h-auto min-h-12 w-full gap-2" onClick={next}>
                {idx + 1 >= total ? (locale === "de" ? "Ergebnis" : "Results") : t("common.next")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              <FinishEarly done={idx + 1} total={total} practice={practice} onFinish={doFinish} />
            </>
          ) : (
            <Button variant="outline" className="h-auto min-h-12 w-full gap-2" onClick={revealTheme}>
              <Eye className="h-4 w-4" aria-hidden />
              {found.size > 0
                ? locale === "de" ? `Die übrigen ${remaining} zeigen` : `Show the other ${remaining}`
                : t("nameall.reveal")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, X, ArrowRight, CornerDownLeft, Plus, Lightbulb, Globe2, Compass, Languages as LangIcon, Coins, Waves, Users, Maximize2, Landmark } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { FlagImage } from "@/components/flag-image";
import { getCountryByCca3, poolForDifficulty, countryName } from "@/data/countries";
import { capitalLabel, countryAccepted } from "@/games/aliases";
import { pickQuestions } from "@/games/round-utils";
import { FinishEarly } from "@/games/finish-early";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import { Button } from "@/components/ui/button";
import { scoreForTrivia } from "@/lib/scoring";
import { currencyLabel } from "@/lib/currency";
import { languageLabel, officialLanguages } from "@/lib/languages";
import { randomFact } from "@/lib/facts";
import { matchAnswer } from "@/lib/fuzzy";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn, sample, shuffle, formatNumber } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { createSeededRandom } from "@/lib/random";
import { GameLoadState } from "@/games/load-state";
import { isLegacyGeoSeed } from "@/lib/geo-content-version";
import { regionLabel, subregionName } from "@/lib/regions";

const PER_ROUND_BUDGET_MS = 15000;

interface Clue {
  icon: typeof Globe2;
  label: string;
  node: React.ReactNode;
  /** Takes the full width of the clue board. */
  wide?: boolean;
}
interface Round {
  answer: Country;
  clues: Clue[];
  options: { id: string; label: string }[];
  accepted: string[];
}

function neighborsOf(c: Country): Country[] {
  return c.borders.map((b) => getCountryByCca3(b)).filter((x): x is Country => !!x);
}
function roundPeople(n: number, locale: string): string {
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-US", { notation: "compact", maximumSignificantDigits: 3 }).format(n);
}

export function NeighborsGame({ difficulty, mode, roundCount, timed, scope, practice, seed, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();

  const rounds = useMemo<Round[]>(() => {
    const random = seed ? createSeededRandom(seed) : Math.random;
    const pool = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
    const candidates = pool.filter((c) => c.region && (c.languages.length > 0 || c.currencies.length > 0));
    const count = roundCount === 0 ? candidates.length : roundCount;

    return pickQuestions(candidates, count, random).map((answer) => {
      const nbs = neighborsOf(answer);
      // Ordered from vague → revealing, so each extra clue helps more.
      const clues: Clue[] = [];
      clues.push({ icon: Globe2, label: t("neighbors.clue.region"), node: regionLabel(answer.region, locale) });
      clues.push({
        icon: Waves,
        label: t("neighbors.clue.coast"),
        node: answer.landlocked ? t("neighbors.clue.coastNo") : t("neighbors.clue.coastYes"),
      });
      if (answer.subregion) clues.push({ icon: Compass, label: t("neighbors.clue.subregion"), node: subregionName(answer.subregion, locale) });
      if (answer.population > 0)
        clues.push({ icon: Users, label: t("neighbors.clue.population"), node: t("neighbors.clue.people", { n: roundPeople(answer.population, locale) }) });
      if (answer.area > 0)
        clues.push({ icon: Maximize2, label: t("neighbors.clue.area"), node: t("neighbors.clue.km2", { n: formatNumber(Math.round(answer.area), locale) }) });
      // Keep the more revealing language/currency/neighbour clues later, while
      // varying the opening deduction instead of always leading with a region.
      if (!isLegacyGeoSeed(seed)) clues.splice(0, clues.length, ...shuffle(clues, random));
      // "Europe" after "Western Europe" costs points and says nothing new.
      const continentAt = clues.findIndex((clue) => clue.icon === Globe2);
      if (!challenge && continentAt > clues.findIndex((clue) => clue.icon === Compass)
        && clues.some((clue) => clue.icon === Compass)) clues.splice(continentAt, 1);
      if (answer.languages.length > 0)
        clues.push({ icon: LangIcon, label: t("neighbors.clue.language"), node: officialLanguages(answer).slice(0, 3).map((name) => languageLabel(name, locale)).join(", ") });
      if (answer.currencies.length > 0)
        clues.push({ icon: Coins, label: t("neighbors.clue.currency"), node: currencyLabel(answer.currencies[0], locale) });
      if (nbs.length > 0)
        clues.push({
          icon: Compass,
          label: t("neighbors.clue.neighbours"),
          wide: true,
          node: (
            <div className="flex flex-wrap gap-1.5">
              {nbs.slice(0, 6).map((n) => (
                <span key={n.cca3} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  <FlagImage code={n.flag} alt="" className="aspect-[4/3] w-4" rounded={false} />
                  {countryName(n, locale)}
                </span>
              ))}
            </div>
          ),
        });
      // Last resort, worth the minimum: without it, small island states and typed rounds had no way out.
      if (answer.capital)
        clues.push({ icon: Landmark, label: locale === "de" ? "Hauptstadt" : "Capital", node: capitalLabel(answer, locale) });

      const distractorPool =
        difficulty === "hard"
          ? pool.filter((c) => c.cca3 !== answer.cca3 && c.region === answer.region)
          : pool.filter((c) => c.cca3 !== answer.cca3);
      const distractors = sample(distractorPool.length >= 3 ? distractorPool : pool.filter((c) => c.cca3 !== answer.cca3), 3, random);
      const options = shuffle([answer, ...distractors], random).map((c) => ({ id: c.cca3, label: countryName(c, locale) }));

      return { answer, clues, options, accepted: countryAccepted(answer) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty, roundCount, locale, scope, seed]);

  const total = rounds.length;
  const budget = total * PER_ROUND_BUDGET_MS;

  const [idx, setIdx] = useState(0);
  // One vague clue ("~24M people") is a coin toss, so a round opens with two at full
  // value. Published duels keep their single opening clue: both sides must match.
  const opening = challenge ? 1 : 2;
  const [revealed, setRevealed] = useState(opening);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);
  const [fact, setFact] = useState("");

  const startRef = useRef(Date.now());
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const bestRef = useRef(0);
  const finishedRef = useRef(false);
  const hitsRef = useRef<string[]>([]);
  const answerLockRef = useRef(false);
  const spellingRetryRef = useRef(false);
  const nextLockRef = useRef(false);
  useEffect(() => { nextLockRef.current = false; }, [idx]);

  const round = rounds[idx];
  const maxClues = round ? round.clues.length : 0;
  const worth = scoreForTrivia(revealed - opening + 1, difficulty);
  const newestClueRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // On small screens a new clue would land behind the sticky answers.
    if (revealed > opening) newestClueRef.current?.scrollIntoView({ block: "nearest" });
  }, [revealed, opening]);
  const resultRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!answered) return;
    nextRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [answered]);

  function doFinish(played = total) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish({
      score: scoreRef.current,
      correct: correctRef.current,
      total: played,
      bestStreak: bestRef.current,
      durationMs: Date.now() - startRef.current,
      mode,
      countryHits: hitsRef.current,
    });
  }

  function commit(correct: boolean) {
    if (answerLockRef.current || finishedRef.current || !round) return;
    answerLockRef.current = true;
    setFact(randomFact(round.answer, locale));
    setAnswered(true);
    setLastCorrect(correct);
    if (correct) {
      sound.correct();
      haptic.success();
      hitsRef.current.push(round.answer.cca3);
      const earned = worth;
      scoreRef.current += earned;
      setScore((s) => s + earned);
      correctRef.current += 1;
      setStreak((s) => {
        const ns = s + 1;
        bestRef.current = Math.max(bestRef.current, ns);
        return ns;
      });
    } else {
      sound.wrong();
      haptic.error();
      setStreak(0);
    }
  }

  function pickOption(id: string) {
    if (answered || answerLockRef.current) return;
    setSelectedId(id);
    commit(id === round.answer.cca3);
  }
  function submitTyped() {
    if (answered || finishedRef.current || answerLockRef.current || !typed.trim()) return;
    const res = matchAnswer(typed, round.accepted);
    if (res.status === "near" && !spellingRetryRef.current) {
      spellingRetryRef.current = true;
      setHint(t("refresh.quiz.retry"));
      return;
    }
    commit(res.status === "correct");
  }
  function next() {
    if (finishedRef.current || nextLockRef.current || !answered) return;
    nextLockRef.current = true;
    if (idx + 1 >= total) {
      doFinish();
      return;
    }
    setIdx(idx + 1);
    answerLockRef.current = false;
    setRevealed(opening);
    setSelectedId(null);
    setAnswered(false);
    setTyped("");
    setHint(null);
    spellingRetryRef.current = false;
  }

  // Timer
  useTimer(timed, budget, startRef, setTimeLeft, () => doFinish());

  if (!round) return <GameLoadState onExit={onExit} empty />;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.neighbors.name")} onExit={onExit}>
        {!practice && <StreakPill value={streak} />}
        {!practice && <ScorePill value={score} />}
        {timed ? <TimerPill ms={timeLeft} danger={timeLeft < 10000} /> : <RoundPill current={idx + 1} total={total} />}
      </GameTopBar>

      <div className="mx-auto w-full max-w-md px-4 pt-3">
        <ProgressBar value={(idx + Number(answered)) / total} />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-4">
        <h1 className="text-center text-lg font-bold">{t("neighbors.promptClues")}</h1>
        <div className="mt-1 flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <span>{t("neighbors.clues", { n: Math.min(revealed, maxClues), max: maxClues })}</span>
          {!answered && !practice && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
              {t("neighbors.worth", { pts: worth })}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 content-start gap-2" aria-live="polite">
          {round.clues.slice(0, revealed).map((clue, i) => {
            const Icon = clue.icon;
            return (
              <motion.div
                key={`${idx}-${i}`}
                ref={i === revealed - 1 ? newestClueRef : undefined}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn("flex min-w-0 scroll-mb-56 items-start gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-left", clue.wide && "col-span-2")}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-muted-foreground">{clue.label}</div>
                  <div className="break-words text-sm font-medium">{clue.node}</div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Clue button and answers keep their place while the clue board grows. */}
        <div className="sticky bottom-0 mt-auto bg-background/95 pb-4 pt-4 backdrop-blur-sm">
          {!answered && revealed < maxClues && (
            <Button
              variant="outline"
              className="mb-2.5 h-auto min-h-12 w-full gap-2"
              onClick={() => { haptic.tap(); setRevealed((r) => Math.min(maxClues, r + 1)); }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {t("neighbors.reveal")}
            </Button>
          )}
          {mode === "choice" ? (
            <div className="grid grid-cols-2 gap-2">
              {round.options.map((o) => {
                const isCorrect = answered && o.id === round.answer.cca3;
                const isWrongPick = answered && o.id === selectedId && !isCorrect;
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={answered}
                    onClick={() => pickOption(o.id)}
                    className={cn(
                      "flex min-h-14 min-w-0 items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-center text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98]",
                      !answered && "border-border bg-card hover:border-primary/50 hover:bg-muted/50",
                      isCorrect && "border-success bg-success/15 text-success",
                      isWrongPick && "border-danger bg-danger/15 text-danger",
                      answered && !isCorrect && !isWrongPick && "border-border bg-card opacity-50"
                    )}
                  >
                    <span className="min-w-0 break-words">{o.label}</span>
                    {isCorrect && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                    {isWrongPick && <X className="h-4 w-4 shrink-0" aria-hidden />}
                  </button>
                );
              })}
            </div>
          ) : !answered && (
            <div>
              <div className="flex gap-2">
                <input
                  value={typed}
                  onChange={(e) => { setTyped(e.target.value); setHint(null); }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    // Focus moves to "Next" on answering; the same key press must not trigger it.
                    e.preventDefault();
                    if (!e.repeat) submitTyped();
                  }}
                  aria-label={t("type.placeholder")}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="words"
                  enterKeyHint="go"
                  spellCheck={false}
                  placeholder={t("type.placeholder")}
                  className="h-12 min-w-0 flex-1 rounded-xl border-2 border-border bg-card px-4 text-base outline-none focus:border-primary"
                />
                <Button size="lg" className="h-12 px-4" disabled={!typed.trim()} onClick={submitTyped} aria-label={t("type.submit")}>
                  <CornerDownLeft className="h-5 w-5" aria-hidden />
                </Button>
              </div>
              {hint && <p role="status" className="mt-2 text-center text-sm font-medium text-amber-800 dark:text-warning">{hint}</p>}
            </div>
          )}
          {answered && (
            <div ref={resultRef} className="mt-3 space-y-2">
              <div className={cn("flex items-start gap-3 rounded-xl p-3", lastCorrect ? "bg-success/10" : "bg-danger/10")} role="status" aria-live="polite">
                <FlagImage code={round.answer.flag} alt="" rounded={false} className="mt-0.5 w-12 shrink-0 rounded-[4px] shadow" />
                <div className="min-w-0">
                  <p className={cn("text-sm font-semibold", lastCorrect ? "text-success" : "text-danger")}>{t(lastCorrect ? "common.correct" : "common.wrong")}</p>
                  <p className="font-bold">{countryName(round.answer, locale)}</p>
                  {fact && <p className="mt-1 flex items-start gap-1 text-xs leading-relaxed text-muted-foreground">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
                    {fact}
                  </p>}
                </div>
              </div>
              <Button ref={nextRef} className="h-auto min-h-12 w-full gap-1.5" onClick={next}>
                {idx + 1 >= total ? (locale === "de" ? "Ergebnis" : "Results") : t("common.next")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              {!challenge && <FinishEarly done={idx + 1} total={total} practice={practice} onFinish={() => doFinish(idx + 1)} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function useTimer(
  timed: boolean,
  budget: number,
  startRef: React.MutableRefObject<number>,
  setTimeLeft: (n: number) => void,
  onTimeout: () => void
) {
  useEffect(() => {
    if (!timed) return;
    const id = setInterval(() => {
      const left = budget - (Date.now() - startRef.current);
      if (left <= 0) {
        clearInterval(id);
        setTimeLeft(0);
        onTimeout();
      } else setTimeLeft(left);
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed]);
}

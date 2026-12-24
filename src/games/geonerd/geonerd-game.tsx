"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Check, GraduationCap, Lightbulb, Repeat2, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import type { ReviewItem } from "@/components/game/review";
import { AnswerDock } from "@/components/game/answer-dock";
import { tileClass, useNumberKeys } from "@/components/game/answers";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { FitFlag, FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { randomFact } from "@/lib/facts";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn, sample } from "@/lib/utils";
import { pickFromDeck, questionDeck } from "./questions";
import { Joker, Ladder, Stairs, StageLights, titleAt, type Mood } from "./stage";

const MAX_LIVES = 3;
const LETTERS = "ABCD";
/** The breath before the verdict; it gets a little longer on the way up. */
const suspense = (round: number) => 650 + Math.min(round, 14) * 45;

type Phase = "asking" | "locked" | "shown";
type Lifeline = "fifty" | "swap" | "second";

export function GeoNerdGame({ practice, seed, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const reduced = useReducedMotion() ?? false;
  const only = useGameInfo()?.only;
  const [deck] = useState(() => questionDeck(seed ?? newRunSeed(), locale, recent));
  // Practising mistakes: these questions only.
  const [missed] = useState(() => (only ? pickFromDeck(deck, only) : null));

  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>("asking");
  const [picked, setPicked] = useState<number | null>(null);
  const [gone, setGone] = useState<readonly number[]>([]);
  const [used, setUsed] = useState<readonly Lifeline[]>([]);
  /** The lifelines at work on this question. */
  const [active, setActive] = useState<readonly Lifeline[]>([]);
  const [log, setLog] = useState<(ReviewItem & { points: number })[]>([]);
  const [fact, setFact] = useState("");
  const phaseNow = useRef<Phase>("asking");
  const started = useRef(Date.now());
  const finished = useRef(false);
  const hits = useRef(new Set<string>());
  const heading = useRef<HTMLHeadingElement>(null);
  const { schedule, clearTimers } = useGameTimeouts();

  const q = missed ? missed[round] : deck(round, active.includes("swap"));
  const shown = phase === "shown", good = picked === q.correctIndex;
  const right = log.filter((item) => item.good).length;
  const lives = practice ? MAX_LIVES : MAX_LIVES - (log.length - right);
  const over = shown && (missed ? round + 1 >= missed.length : lives <= 0);
  const score = practice ? 0 : log.reduce((sum, item) => sum + item.points, 0);
  const streaks = log.reduce((all, item) => { const now = item.good ? all.now + 1 : 0; return { now, best: Math.max(all.best, now) }; }, { now: 0, best: 0 });
  const country = q.factCca3 ? getCountryByCca3(q.factCca3) : undefined;
  const flagOf = (index: number) => { const code = q.optionCodes?.[index]; return code ? getCountryByCca3(code)?.flag : undefined; };
  const title = shown && !practice ? titleAt(round, locale) : null;
  const mood: Mood = shown ? (good ? "good" : "bad") : phase === "locked" ? "locked" : "calm";

  function go(phase: Phase) { phaseNow.current = phase; setPhase(phase); }

  function finish() {
    if (finished.current || !log.length) return;
    finished.current = true;
    clearTimers();
    onFinish({
      score, correct: right, total: log.length, bestStreak: streaks.best, durationMs: Date.now() - started.current,
      mode: "survival", countryHits: [...hits.current], marks: log.map((item) => item.good), review: log,
    });
  }

  function pick(index: number) {
    if (phaseNow.current !== "asking" || gone.includes(index) || index >= q.options.length || finished.current) return;
    setPicked(index);
    go("locked");
    sound.tick(); haptic.tap();
    if (reduced) reveal(index); else schedule(() => latest.current.reveal(index), suspense(round));
  }

  function reveal(index = picked) {
    if (phaseNow.current !== "locked" || index === null) return;
    clearTimers();
    const correct = index === q.correctIndex;
    if (!correct && active.includes("second") && gone.length < 3) {
      // The second chance: this one is out, the question stays.
      sound.wrong(); haptic.error();
      setGone([...gone, index]);
      setActive(active.filter((entry) => entry !== "second"));
      setPicked(null);
      go("asking");
      return;
    }
    if (correct) { sound.correct(); haptic.success(); if (q.factCca3) hits.current.add(q.factCca3); } else { sound.wrong(); haptic.error(); }
    setLog([...log, {
      key: q.key, good: correct, points: correct ? q.points : 0, answer: q.options[q.correctIndex],
      subject: q.about ? `${q.about}: ${q.text}` : q.text, flag: flagOf(q.correctIndex) ?? country?.flag, picked: correct ? undefined : q.options[index],
    }]);
    setFact(q.explain ?? (country ? randomFact(country, locale) : ""));
    go("shown");
  }

  function next() {
    if (phaseNow.current !== "shown" || finished.current) return;
    if (over) { finish(); return; }
    setRound(round + 1); setPicked(null); setGone([]); setActive([]);
    go("asking");
  }

  function playLifeline(lifeline: Lifeline) {
    if (phaseNow.current !== "asking" || used.includes(lifeline)) return;
    sound.tick(); haptic.tap();
    setUsed([...used, lifeline]);
    if (lifeline === "swap") setGone([]);
    // Two wrong answers go; the right one and one other stay.
    if (lifeline === "fifty") setGone([...new Set([...gone, ...sample(q.options.map((_, index) => index).filter((index) => index !== q.correctIndex && !gone.includes(index)), Math.max(0, 2 - gone.length))])]);
    setActive([...active, lifeline]);
  }

  const latest = useRef({ pick, reveal, next, finish });
  useEffect(() => { latest.current = { pick, reveal, next, finish }; });

  useNumberKeys((index) => pick(index), phase === "asking");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || document.querySelector('[role="dialog"]')) return;
      const letter = LETTERS.indexOf(event.key.toUpperCase());
      if (event.key.length === 1 && letter >= 0) { event.preventDefault(); latest.current.pick(letter); return; }
      if ((event.key === "Enter" || event.key === " ") && phaseNow.current === "locked") { event.preventDefault(); latest.current.reveal(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => { if (!document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [q.key]);

  // The run is over, but the player may close the page before looking at the result.
  useCommitOnLeave(finish, { active: over && !practice, hiddenMs: 20_000 });

  const marks = log.map((item) => item.good);
  const lifelines: { id: Lifeline; label: string; icon: React.ReactNode }[] = [
    { id: "fifty", label: de ? "Zwei weg" : "Two out", icon: "50:50" },
    ...(missed ? [] : [{ id: "swap" as const, label: de ? "Neue Frage" : "New question", icon: <Repeat2 className="h-6 w-6" aria-hidden /> }]),
    { id: "second", label: de ? "Zwei Versuche" : "Two tries", icon: "×2" },
  ];

  return (
    // A tap anywhere shortens the suspense.
    <div className="dark night-ground relative isolate flex flex-1 flex-col overflow-clip text-foreground" onClick={() => reveal()}>
      <StageLights mood={mood} turn={round} />
      <GameTopBar title={t("games.millionaire.name")} onExit={onExit} leave={{ done: log.length, total: missed?.length ?? log.length, practice, onFinish: finish }}>
        {missed && <RoundPill current={round + 1} total={missed.length} />}
        {!practice && <LivesPill lives={lives} max={MAX_LIVES} />}
        <StreakPill value={streaks.now} />
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      {missed && <ProgressBar value={log.length / missed.length} />}

      <div className={cn("mx-auto grid min-h-[calc(100dvh-3.6rem)] w-full max-w-6xl flex-1 px-4 pt-3 lg:items-center lg:gap-10 lg:py-6", shown ? "pb-0" : "pb-3", practice ? "lg:max-w-3xl" : "lg:grid-cols-[minmax(0,1fr)_17rem]")}>
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          {!practice && <Stairs round={round} marks={marks} locale={locale} />}

          <div key={q.key} className={cn("prompt-in flex flex-1 flex-col items-center justify-center rounded-3xl bg-slate-950/65 px-5 text-center ring-1 ring-inset ring-white/15 lg:min-h-64 lg:flex-none lg:gap-4 lg:px-10 lg:py-4", shown ? "gap-1.5 py-2" : "gap-2.5 py-4")}>
            {q.flagOnly
              ? <div className={cn("play-picture w-full lg:!h-60", shown && "max-lg:!min-h-16")}><FitFlag code={q.flag!} max="22rem" /></div>
              : q.about && (
                <div className="flex max-w-full items-center justify-center gap-3">
                  {q.flag && <FlagImage code={q.flag} className="w-12 shrink-0 rounded-md lg:w-16" />}
                  <p aria-hidden className="text-balance font-display text-[26px] font-bold leading-none text-amber-300 lg:text-4xl">{q.about}</p>
                </div>
              )}
            <h2 ref={heading} tabIndex={-1} className={cn("text-balance font-display font-bold leading-tight outline-none", shown && "max-lg:text-lg", q.text.length > 90 ? "text-xl lg:text-2xl" : q.flagOnly ? "text-xl lg:text-3xl" : q.about || q.text.length > 48 ? "text-2xl lg:text-4xl" : "text-[30px] lg:text-[42px]")}>
              {q.about && <span className="sr-only">{q.about}: </span>}{q.text}
            </h2>
          </div>

          <div role="group" aria-label={de ? "Antworten" : "Answers"} className="grid auto-rows-fr grid-cols-2 gap-2 lg:gap-3">
            {q.options.map((option, index) => {
              const isRight = shown && index === q.correctIndex, isWrong = shown && index === picked && !isRight;
              const locked = phase === "locked" && index === picked, out = gone.includes(index) && !shown;
              const flag = shown ? flagOf(index) : undefined;
              return (
                <button
                  key={`${q.key}-${index}`} type="button" disabled={phase !== "asking" || out} aria-hidden={out || undefined}
                  onClick={(event) => { event.stopPropagation(); pick(index); }}
                  className={cn(
                    tileClass(isRight ? "right" : isWrong ? "wrong" : shown || (phase === "locked" && !locked) ? "rest" : "open", true),
                    "min-h-16 lg:min-h-18 lg:text-lg", locked && "border-amber-300 bg-amber-300 text-slate-950 backdrop-blur-none", out && "opacity-0",
                  )}
                >
                  {flag
                    ? <FlagImage code={flag} className="w-8 shrink-0 rounded-[4px] lg:w-10" />
                    : <span aria-hidden className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-base font-bold", locked ? "bg-slate-950/15" : isRight || isWrong ? "bg-white/20" : "bg-amber-300/15 text-amber-300")}>{LETTERS[index]}</span>}
                  <span className="min-w-0 flex-1 hyphens-auto break-words pr-1">
                    {option}
                    {shown && q.notes && q.notes[index] !== option && <span className="mt-0.5 block text-xs font-medium tabular-nums opacity-85">{q.notes[index]}</span>}
                  </span>
                  {isRight && <Check className="absolute right-1.5 top-1.5 h-4.5 w-4.5" strokeWidth={3.2} aria-label={t("common.correct")} />}
                  {isWrong && <X className="absolute right-1.5 top-1.5 h-4.5 w-4.5" strokeWidth={3.2} aria-label={t("common.wrong")} />}
                </button>
              );
            })}
          </div>

          <div className="lg:min-h-56">
          {shown ? (
            <AnswerDock
              className="lg:static" good={good} answer={q.options[q.correctIndex]} flag={flagOf(q.correctIndex) ?? country?.flag}
              picked={good || picked === null ? undefined : { label: q.options[picked], flag: flagOf(picked) }} place={country} points={practice ? 0 : good ? q.points : 0} streak={streaks.now} last={over} onNext={next}
            >
              {title && <p className="flex items-center gap-2 font-display text-lg font-bold leading-tight text-amber-300"><GraduationCap className="h-6 w-6 shrink-0" aria-hidden />{de ? `Frage ${round + 1} erreicht: Du bist ${title}` : `You reached question ${round + 1}: ${title}`}</p>}
              {fact && <p className="flex items-start gap-1.5"><Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden /><span className={q.explain ? "line-clamp-3" : "line-clamp-2 lg:line-clamp-3"}>{!q.explain && country && q.options[q.correctIndex] !== countryName(country, locale) ? `${countryName(country, locale)}: ` : ""}{fact}</span></p>}
            </AnswerDock>
          ) : (
            <div className={cn("flex justify-center gap-3 pt-0.5 transition-opacity duration-200 lg:gap-6", phase === "locked" && "opacity-40")}>
              {lifelines.map(({ id, label, icon }) => (
                <Joker key={id} label={label} usedLabel={de ? "benutzt" : "used"} used={used.includes(id)} active={id === "second" && active.includes("second")} disabled={phase !== "asking"} onUse={() => playLifeline(id)}>{icon}</Joker>
              ))}
            </div>
          )}
          </div>
        </div>
        {!practice && <Ladder round={round} marks={marks} locale={locale} />}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useNumberKeys } from "@/components/game/answers";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, LivesPill, ProgressBar, RoundPill, ScorePill, StreakPill, TimerPill } from "@/components/game/hud";
import { preloadLocator } from "@/components/game/locator-globe";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { GameLoadState } from "@/games/load-state";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { randomFact } from "@/lib/facts";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { haptic } from "@/lib/haptics";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { paintPool, paintRounds, roundKey } from "./deck";
import { Comparison, Mixer, mixToHex, PaintBox, type Mix } from "./paint-box";
import { PaintedFlag, useArtwork, type Coat } from "./painted-flag";
import { closeness, paintNames } from "./palette";

const MAX_LIVES = 3;
const WRONG_PENALTY = 25;
/** Thinking time per flag. The clock rests while an answer is shown. */
const PER_FLAG_MS = 18000;
/** After a right answer the next area follows as soon as the paint is on. */
const NEXT_AREA_MS = 640;
/** From here on a mixed colour counts as right. */
const GOOD_MATCH = 80;

interface Verdict { good: boolean; picked?: string; percent?: number; points: number; flagDone: boolean }

export function ColorFlagGame({ difficulty, variant, roundCount, timed, practice, seed, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const pro = variant === "pro";
  const dealt = useMemo(() => paintRounds({ difficulty, count: roundCount === 0 ? paintPool(difficulty).length : roundCount, seed, recent }), [difficulty, roundCount, seed, recent]);
  const rounds = usePracticeRounds(dealt, roundKey);
  const total = rounds.length, budget = total * PER_FLAG_MS;

  const [idx, setIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [coats, setCoats] = useState<(Coat & { good: boolean })[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [mix, setMix] = useState<Mix | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [timeLeft, setTimeLeft] = useState(budget);
  const { schedule, clearTimers } = useGameTimeouts();

  const run = useRef({ startedAt: Date.now(), roundAt: 0, used: 0, score: 0, streak: 0, best: 0, correct: 0, answers: 0, lives: MAX_LIVES, earned: 0, slips: [] as string[], shares: [] as number[], review: [] as ReviewItem[], hits: [] as string[], locked: false, booked: false, finished: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const round = rounds[idx];
  const { artwork, failed, retry } = useArtwork(round?.country.flag, rounds[idx + 1]?.country.flag);
  const names = useMemo(() => (round ? paintNames(round.box, locale) : []), [round, locale]);
  const nameOf = (hex: string) => names[round?.box.indexOf(hex) ?? -1] ?? "";
  /** Mixing starts far away from the answer, whatever it is. */
  const start = useMemo<Mix>(() => ({ h: Math.floor(createSeededRandom(`${seed ?? "free"}:mix:${round?.country.cca3}:${step}`)() * 360), s: 55, l: 62 }), [seed, round, step]);

  const asking = !!artwork && !verdict && coats.length === step;
  useNumberKeys((index) => { const hex = round?.box[index]; if (hex && !pro) pick(hex); }, asking && !pro);
  useEffect(preloadLocator, []);
  useEffect(() => { if (!document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [idx]);

  const waiting = !artwork || !!verdict;
  // The clock runs only while there is something to answer.
  useEffect(() => {
    const state = run.current;
    if (waiting) return;
    state.roundAt = Date.now();
    return () => { state.used += Date.now() - state.roundAt; };
  }, [waiting]);

  /** Books the current flag for the list at the end. */
  function book() {
    const state = run.current;
    if (state.booked || !round) return;
    state.booked = true;
    const { slips, shares } = state, name = countryName(round.country, locale), good = !slips.length;
    if (good && shares.length === round.areas.length) state.hits.push(round.country.cca3);
    state.review.push({
      key: roundKey(round), good, answer: name, flag: round.country.flag,
      ...(pro ? { subject: de ? `Im Schnitt ${Math.round(shares.reduce((sum, share) => sum + share, 0) / shares.length)} % getroffen` : `${Math.round(shares.reduce((sum, share) => sum + share, 0) / shares.length)} % match on average` } : good ? {} : { picked: slips.join(", ") }),
    });
  }

  function finish() {
    const state = run.current;
    if (state.finished) return;
    if (!state.booked && state.slips.length) book();
    state.finished = true;
    clearTimers();
    onFinish({
      // The clock can run out before the first answer.
      score: state.score, correct: state.correct, total: Math.max(1, state.answers), bestStreak: state.best, durationMs: Math.max(500, Date.now() - state.startedAt),
      mode: pro ? "pro" : "swatch", countryHits: state.hits, marks: state.review.map((item) => item.good), review: state.review,
    });
  }
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });

  useEffect(() => {
    if (!timed || waiting) return;
    const id = setInterval(() => {
      const left = Math.max(0, budget - run.current.used - (Date.now() - run.current.roundAt));
      setTimeLeft(left);
      if (left === 0) { clearInterval(id); finishRef.current(); }
    }, 200);
    return () => clearInterval(id);
  }, [timed, waiting, budget]);

  if (!round) return <GameLoadState onExit={onExit} empty />;
  const { country, areas, box } = round, name = countryName(country, locale), target = areas[step]?.hex ?? areas[0].hex;
  const flagDone = coats.length === areas.length, over = !practice && !pro && lives === 0;

  function answer(good: boolean, points: number, coat: Coat, detail: { picked?: string; percent?: number }) {
    const state = run.current, last = step + 1 >= areas.length;
    state.locked = true;
    state.answers += 1;
    state.shares.push(detail.percent ?? (good ? 100 : 0));
    if (good) {
      state.correct += 1;
      state.streak += 1;
      state.best = Math.max(state.best, state.streak);
    } else {
      state.streak = 0;
      state.slips.push(detail.picked ? (de ? `${nameOf(detail.picked)} statt ${nameOf(target)}` : `${nameOf(detail.picked)} instead of ${nameOf(target)}`) : `${detail.percent} %`);
    }
    const before = state.score;
    if (!practice) state.score = Math.max(0, state.score + points);
    state.earned += Math.max(0, state.score - before);
    setScore(state.score);
    setStreak(state.streak);
    setCoats((list) => [...list, { ...coat, good }]);
    if (good) { sound.correct(); haptic.tap(); } else { (pro ? sound.tick : sound.wrong)(); haptic.error(); }
    if (last) { book(); if (good) haptic.success(); }
    // Only mistakes, mixed colours and finished flags wait for the player.
    if (good && !last && !pro) { schedule(() => goOn(), NEXT_AREA_MS); return; }
    setVerdict({ good, ...detail, points: last && !pro && good ? state.earned : Math.max(0, state.score - before), flagDone: last });
  }

  function pick(hex: string) {
    const state = run.current;
    if (!asking || state.locked || state.finished || coats.some((coat) => coat.hex === hex)) return;
    const good = hex === target;
    if (!good && !practice) { state.lives -= 1; setLives(state.lives); }
    answer(good, good ? Math.round(100 * DIFFICULTY_MULTIPLIER[difficulty]) : -WRONG_PENALTY, { hex: target }, good ? {} : { picked: hex });
  }

  function confirm() {
    const state = run.current;
    if (!asking || state.locked || state.finished) return;
    const mine = mixToHex(mix ?? start), share = closeness(mine, target), percent = Math.round(share * 100);
    answer(percent >= GOOD_MATCH, Math.round(120 * share * DIFFICULTY_MULTIPLIER[difficulty]), { hex: target, from: mine }, { percent });
  }

  function goOn() {
    const state = run.current;
    if (state.finished || !state.locked) return;
    if (!practice && !pro && state.lives <= 0) { book(); finish(); return; }
    const last = state.shares.length >= areas.length;
    if (last && idx + 1 >= total) { finish(); return; }
    state.locked = false;
    setVerdict(null);
    setMix(null);
    if (!last) { setStep(state.shares.length); return; }
    Object.assign(state, { earned: 0, slips: [], shares: [], booked: false });
    setCoats([]);
    setStep(0);
    setIdx(idx + 1);
  }

  const right = coats.filter((coat) => coat.good).length;
  const policy = getFlagPolicyNote(country.flag, locale);
  const decoy = verdict?.picked && !areas.some((area) => area.hex === verdict.picked);
  const mine = mixToHex(mix ?? start), small = !!areas[step]?.spot;
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.colorflag.name")} onExit={onExit} leave={{ done: idx + Number(coats.length > 0), total, practice, onFinish: finish }}>
        {!practice && <StreakPill value={streak} />}
        {!pro && !practice && <LivesPill lives={lives} max={MAX_LIVES} />}
        {!practice && <ScorePill value={score} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 12000} />}
        <RoundPill current={idx + 1} total={total} />
      </GameTopBar>
      <ProgressBar value={(idx + coats.length / areas.length) / total} />

      <div className="play-stage sm:max-lg:landscape:max-w-[52rem]! sm:max-lg:landscape:flex-row! sm:max-lg:landscape:gap-6">
        <div className="flex min-h-0 flex-1 flex-col">
          <h2 ref={heading} tabIndex={-1} className="text-balance pt-1 text-center font-display text-[26px] font-bold leading-tight outline-none sm:text-3xl lg:text-4xl">{name}</h2>
          <ol className="mt-1.5 flex min-h-6 items-center justify-center gap-2 lg:mt-3 lg:gap-2.5" aria-label={de ? `Fläche ${Math.min(step + 1, areas.length)} von ${areas.length}` : `Area ${Math.min(step + 1, areas.length)} of ${areas.length}`}>
            {areas.map((area, index) => {
              const coat = coats[index];
              return <li key={area.hex} aria-hidden className={cn("h-4.5 w-4.5 rounded-full transition-transform lg:h-6 lg:w-6", coat ? (coat.good ? "tile-pop ring-1 ring-black/25 dark:ring-white/40" : "ring-2 ring-danger ring-offset-2 ring-offset-background") : index === step ? "scale-110 bg-[repeating-linear-gradient(-45deg,var(--primary)_0_3px,white_3px_6px)] ring-2 ring-primary" : "border-2 border-dashed border-muted-foreground/50")} style={coat && { background: coat.hex }} />;
            })}
          </ol>
          <div className="play-picture mt-2.5 lg:mt-5 lg:!h-[min(50dvh,25rem)]">
            {artwork
              ? <div key={country.cca3} className="prompt-in"><PaintedFlag code={country.flag} areas={areas} artwork={artwork} coats={coats} current={asking ? step : -1} mixing={pro && mix ? mine : undefined} done={flagDone} locale={locale} /></div>
              : failed
                ? <div className="flex flex-col items-center gap-3 text-center"><p role="alert" className="text-sm text-muted-foreground">{de ? "Diese Flagge lädt gerade nicht." : "This flag does not load right now."}</p><Button variant="secondary" onClick={retry}>{de ? "Nochmal laden" : "Load again"}</Button></div>
                : <span className="block aspect-[3/2] w-[min(100cqw,calc(100cqh*1.5))] animate-pulse rounded-xl bg-muted" />}
          </div>
        </div>

        <div className={cn("flex min-w-0 flex-col justify-end gap-3 pt-3 lg:justify-start lg:pt-0 sm:max-lg:landscape:flex-1 sm:max-lg:landscape:pt-0", pro ? "max-lg:min-h-[17.9rem]" : "max-lg:min-h-[14.5rem]", box.length === 8 && !pro ? "lg:min-h-[35.5rem]" : "lg:min-h-[31rem]")}>
          <div className={cn("flex flex-col gap-2 lg:gap-4", verdict && "max-lg:hidden")}>
            <p className={cn("text-center text-sm text-muted-foreground lg:text-left lg:font-display lg:text-2xl lg:font-bold lg:text-foreground", verdict && "lg:invisible")}>
              {pro ? (de ? `Mische die Farbe der ${small ? "umkreisten Stelle" : "gestreiften Fläche"}.` : `Mix the colour of the ${small ? "circled part" : "hatched area"}.`) : de ? `Welche Farbe hat die ${small ? "umkreiste Stelle" : "gestreifte Fläche"}?` : `What colour is the ${small ? "circled part" : "hatched area"}?`}
            </p>
            {pro
              ? !verdict && <Mixer mix={mix ?? start} locale={locale} onChange={setMix} />
              : <PaintBox box={box} names={names} used={coats.map((coat) => coat.hex)} right={verdict ? coats.at(-1)?.hex : undefined} wrong={verdict?.picked} locale={locale} onPick={pick} />}
            {pro && !verdict && <Button size="lg" className="w-full" disabled={!asking} onClick={confirm}>{t("colorflag.confirm")}</Button>}
          </div>
          <p role="status" className="sr-only">{coats.length > 0 && !verdict && (coats.at(-1)!.good ? `${t("common.correct")} ${nameOf(coats.at(-1)!.hex)}` : "")}</p>
          {verdict && (
            <AnswerDock
              key={`${country.cca3}-${coats.length}`} good={verdict.good} points={practice ? 0 : verdict.points} streak={practice || pro ? 0 : streak} last={over || verdict.flagDone && idx + 1 >= total} onNext={goOn}
              place={verdict.flagDone ? country : undefined}
              title={verdict.percent !== undefined ? (de ? `${verdict.percent} % getroffen` : `${verdict.percent} % match`)
                : verdict.picked ? (de ? `Richtig ist ${nameOf(coats.at(-1)!.hex)}` : `It is ${nameOf(coats.at(-1)!.hex).toLowerCase()}`)
                  : right === areas.length ? (de ? "Perfekt gemalt!" : "Perfectly painted!") : de ? "Fertig gemalt!" : "Finished!"}
              picked={verdict.picked ? { label: nameOf(verdict.picked) } : undefined}
            >
              {verdict.percent !== undefined && <Comparison mine={coats.at(-1)!.from ?? mine} real={coats.at(-1)!.hex} locale={locale} />}
              {verdict.picked && <p>{decoy ? (de ? `${nameOf(verdict.picked)} kommt in dieser Flagge nicht vor.` : `This flag has no ${nameOf(verdict.picked).toLowerCase()}.`) : de ? `${nameOf(verdict.picked)} gehört auf eine andere Fläche.` : `${nameOf(verdict.picked)} belongs to another area.`}</p>}
              {verdict.flagDone && !pro && right < areas.length && <p className="font-semibold text-foreground">{de ? `${right} von ${areas.length} Flächen richtig` : `${right} of ${areas.length} areas right`}</p>}
              {verdict.flagDone && (policy ? <p className="max-lg:line-clamp-3">{policy}</p> : right === areas.length && verdict.percent === undefined && <p className="max-lg:line-clamp-2">{randomFact(country, locale, createSeededRandom(`${seed ?? ""}:fact:${country.cca3}`))}</p>)}
            </AnswerDock>
          )}
        </div>
      </div>
    </div>
  );
}

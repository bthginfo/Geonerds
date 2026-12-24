"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Check, CornerDownLeft, Eye, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill, TimerPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { GameLoadState } from "@/games/load-state";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn, shuffle } from "@/lib/utils";
import { useArrowGrid } from "./arrow-grid";
import { BOARD_HEIGHT, boardHeight, CountRing, PickBoard, SetBoard, Shelf } from "./board";
import { themeNote, whyNot } from "./notes";
import { decoys, defensible, generateThemes, RANKINGS, themeKey } from "./themes";
import { completedName, readName } from "./typing";
import { useWide } from "./use-wide";

const STEP_POINTS = 40;
const WRONG_PENALTY = 20;
/** Thinking time per set. The clock rests while the answer is shown. */
const PER_THEME_MS = 25000;

interface Note { tone: "good" | "bad" | "plain"; code?: string; text: string; id: number }

export function NameAllGame({ difficulty, mode, roundCount, timed, practice, seed, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const typing = mode === "type";
  const wide = useWide();
  const dealt = useMemo(
    () => generateThemes(difficulty, locale, roundCount === 0 ? Infinity : roundCount, typing ? "type" : "choice", seed ? createSeededRandom(seed) : Math.random, recent),
    [difficulty, roundCount, locale, typing, seed, recent],
  );
  const themes = usePracticeRounds(dealt, themeKey);
  const total = themes.length, budget = total * PER_THEME_MS;

  const [idx, setIdx] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  /** Wrong picks stay crossed out, so the same mistake cannot cost points twice. */
  const [wrong, setWrong] = useState<string[]>([]);
  const [solved, setSolved] = useState<{ complete: boolean; earned: number } | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [typed, setTyped] = useState("");
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(budget);

  const run = useRef({ startedAt: Date.now(), roundAt: Date.now(), used: 0, score: 0, before: 0, streak: 0, best: 0, correct: 0, targets: 0, found: [] as string[], wrong: [] as string[], review: [] as ReviewItem[], hits: [] as string[], closed: false, finished: false, notes: 0 });
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const theme = themes[idx];

  const board = useMemo(() => {
    if (!theme) return { codes: [] as string[], answer: [] as string[] };
    const random = seed ? createSeededRandom(`${seed}:chips:${theme.id}`) : Math.random;
    const name = (code: string) => countryName(getCountryByCca3(code)!, locale);
    return {
      codes: typing ? [] : shuffle([...theme.targets, ...decoys(theme, difficulty, locale, random)], random),
      // Rankings in their order, everything else by name.
      answer: RANKINGS[theme.id] ? theme.targets : [...theme.targets].sort((a, b) => name(a).localeCompare(name(b), locale)),
    };
  }, [theme, typing, seed, difficulty, locale]);

  useArrowGrid("[data-cell]:not([aria-disabled=true])", !solved && !typing);
  useEffect(() => {
    run.current.roundAt = Date.now();
    if (document.querySelector('[role="dialog"]')) return;
    if (typing && window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
    else heading.current?.focus({ preventScroll: true });
  }, [idx, typing]);

  function say(tone: Note["tone"], text: string, code?: string) { setNote({ tone, text, code, id: ++run.current.notes }); }

  /** Books the current set: once, whether it was completed, given up or cut short. */
  function close(complete: boolean) {
    const state = run.current;
    if (state.closed || !theme) return;
    state.closed = true;
    state.used += Date.now() - state.roundAt;
    state.targets += theme.targets.length;
    const missing = board.answer.filter((code) => !state.found.includes(code)).map((code) => countryName(getCountryByCca3(code)!, locale));
    const some = missing.length > 6 ? `${missing.slice(0, 5).join(", ")} ${de ? `und ${missing.length - 5} weitere` : `and ${missing.length - 5} more`}` : missing.join(", ");
    state.review.push({
      key: theme.id, good: complete, answer: theme.title,
      subject: complete ? (de ? `Alle ${theme.targets.length} gefunden` : `All ${theme.targets.length} found`) : de ? `${state.found.length} von ${theme.targets.length}, es fehlten ${some}` : `${state.found.length} of ${theme.targets.length}, missing ${some}`,
    });
  }

  function finish() {
    const state = run.current;
    if (state.finished) return;
    // A set the player has begun counts, one they only looked at does not.
    if (!state.closed && (state.found.length || state.wrong.length || !state.review.length)) close(false);
    state.finished = true;
    onFinish({
      score: state.score, correct: state.correct, total: state.targets, bestStreak: state.best, durationMs: Date.now() - state.startedAt,
      mode: typing ? "type" : "choice", countryHits: state.hits, marks: state.review.map((item) => item.good), review: state.review,
    });
  }
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });

  useEffect(() => {
    if (!timed || solved) return;
    const id = setInterval(() => {
      const left = Math.max(0, budget - run.current.used - (Date.now() - run.current.roundAt));
      setTimeLeft(left);
      if (left === 0) { clearInterval(id); finishRef.current(); }
    }, 200);
    return () => clearInterval(id);
  }, [timed, solved, idx, budget]);

  if (!theme) return <GameLoadState onExit={onExit} empty />;
  const set = theme, size = set.targets.length;

  function settle(complete: boolean) {
    const state = run.current;
    if (state.closed || state.finished) return;
    if (!complete) { state.streak = 0; setStreak(0); sound.tick(); }
    close(complete);
    setSolved({ complete, earned: practice ? 0 : Math.max(0, state.score - state.before) });
    setTyped("");
  }

  function hit(code: string) {
    const state = run.current, country = getCountryByCca3(code)!;
    if (state.closed || state.finished || state.found.includes(code)) return;
    state.found.push(code);
    state.hits.push(code);
    state.correct += 1;
    state.streak += 1;
    state.best = Math.max(state.best, state.streak);
    if (!practice) state.score += Math.round(STEP_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
    setFound([...state.found]);
    setScore(state.score);
    setStreak(state.streak);
    sound.correct();
    haptic.success();
    const more = themeNote(set.id, country, locale), left = size - state.found.length;
    say("good", more ? `${countryName(country, locale)}: ${more}` : left ? `${countryName(country, locale)}${de ? `, noch ${left}` : `, ${left} to go`}` : countryName(country, locale), code);
    if (!left) settle(true);
  }

  function miss(code: string) {
    const state = run.current, country = getCountryByCca3(code)!;
    if (state.closed || state.finished) return;
    const reason = `${countryName(country, locale)}: ${whyNot(set.id, country, locale)}`;
    if (state.wrong.includes(code)) { say("plain", reason, code); return; }
    state.wrong.push(code);
    setWrong([...state.wrong]);
    say("bad", reason, code);
    haptic.error();
    if (defensible(set, country)) return;
    sound.wrong();
    state.streak = 0;
    setStreak(0);
    if (practice) return;
    state.score = Math.max(0, state.score - WRONG_PENALTY);
    setScore(state.score);
  }

  const pick = (code: string) => { if (set.targets.includes(code)) hit(code); else miss(code); };

  function type(text: string) {
    const code = completedName(text);
    if (code && set.targets.includes(code) && !found.includes(code)) { setTyped(""); hit(code); } else setTyped(text);
  }

  function submit() {
    if (!typed.trim()) return;
    const read = readName(typed, set.targets.filter((code) => !found.includes(code)));
    // A slip of the pen costs nothing and stays there to be corrected.
    if (!read || "near" in read) { say("plain", read ? t("refresh.quiz.retry") : de ? `„${typed.trim()}“ kenne ich nicht.` : `I do not know “${typed.trim()}”.`); return; }
    setTyped("");
    if (found.includes(read.code)) say("plain", de ? `${countryName(getCountryByCca3(read.code)!, locale)} hast du schon.` : `You already have ${countryName(getCountryByCca3(read.code)!, locale)}.`, read.code);
    else pick(read.code);
  }

  function advance() {
    if (!solved || run.current.finished) return;
    if (idx + 1 >= total) { finish(); return; }
    Object.assign(run.current, { found: [], wrong: [], closed: false, before: run.current.score });
    setFound([]);
    setWrong([]);
    setSolved(null);
    setNote(null);
    setTyped("");
    setIdx(idx + 1);
  }

  const started = found.length + wrong.length > 0;
  const status = (
    <p key={note?.id ?? 0} role="status" aria-live="polite" className={cn("flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 py-1.5 text-[13.5px] font-semibold leading-tight lg:text-[15px]", !note ? "text-muted-foreground" : note.tone === "good" ? "animate-pop bg-success/12 text-success" : note.tone === "bad" ? "animate-pop bg-danger/10 text-danger" : "animate-pop bg-muted")}>
      {note?.tone === "good" ? <Check className="h-4.5 w-4.5 shrink-0" strokeWidth={3} aria-hidden /> : note?.tone === "bad" && <X className="h-4.5 w-4.5 shrink-0" strokeWidth={3} aria-hidden />}
      <span className="min-w-0">{note?.text ?? (typing ? (de ? "Fertige Namen zählen sofort." : "Complete names count at once.") : de ? "Tippe alle Länder an, die passen." : "Tap every country that fits.")}</span>
    </p>
  );
  const giveUp = (
    <Button variant="secondary" className="min-h-12 shrink-0 rounded-2xl px-4" onClick={() => settle(false)} aria-label={de ? `Die übrigen ${size - found.length} zeigen` : `Show the other ${size - found.length}`}>
      <Eye className="h-5 w-5" aria-hidden />{de ? "Auflösen" : "Reveal"}
    </Button>
  );
  const title = <h2 ref={heading} tabIndex={-1} className={cn("min-w-0 flex-1 text-balance font-display font-bold leading-[1.15] outline-none lg:text-3xl", set.title.length > 42 ? "text-[19px]" : "text-[22px]")}>{set.title}</h2>;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-1 flex-col">
        <GameTopBar title={t("games.nameall.name")} onExit={onExit} leave={{ done: idx + Number(solved !== null || started), total, practice, onFinish: finish }}>
          {!practice && <StreakPill value={streak} />}
          {!practice && <ScorePill value={score} />}
          {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10000} />}
          <RoundPill current={idx + 1} total={total} />
        </GameTopBar>
        <ProgressBar value={(idx + (solved ? 1 : found.length / size)) / total} />

        <div className="play-stage">
          <div className={cn("flex min-h-0 flex-col lg:flex-none", (!typing || solved) && "flex-1")}>
            <div className="flex min-h-14 items-center gap-3 lg:mb-5">{title}{!wide && !solved && <CountRing found={found.length} total={size} locale={locale} />}</div>
            {typing && !solved && (
              <form className="mt-3 flex gap-2 lg:mt-0" onSubmit={(event) => { event.preventDefault(); submit(); }}>
                <input
                  ref={input} value={typed} onChange={(event) => type(event.target.value)} aria-label={t("type.placeholder")} placeholder={t("type.placeholder")}
                  autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="done" spellCheck={false}
                  className="h-14 min-w-0 flex-1 rounded-2xl border-2 border-border bg-card px-4 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-primary"
                />
                <Button type="submit" size="lg" className="h-14 rounded-2xl px-4" disabled={!typed.trim()} aria-label={t("type.submit")}><CornerDownLeft className="h-5 w-5" aria-hidden /></Button>
              </form>
            )}
            {typing && !solved && <div className="mt-2 flex gap-2 lg:mt-3">{status}{giveUp}</div>}
            {!typing && !wide && !solved && <div className="mt-2.5"><Shelf id={set.id} found={found} total={size} wide={false} locale={locale} /></div>}
            {(!typing || solved) && (
              <div key={`${set.id}${solved ? "-answer" : ""}`} style={boardHeight(solved ? size : board.codes.length, solved !== null)} className={cn(BOARD_HEIGHT, "mt-3 grid flex-1 basis-0 lg:mt-0 lg:h-[min(60dvh,32rem)] lg:flex-none", !solved && "prompt-in")}>
                {solved ? <SetBoard id={set.id} codes={board.answer} found={found} solved locale={locale} /> : <PickBoard id={set.id} codes={board.codes} found={found} wrong={wrong} locale={locale} onPick={pick} />}
              </div>
            )}
          </div>

          <div className={cn("flex min-w-0 flex-col gap-3 pt-3 lg:pt-0", typing && !solved && "min-h-0 flex-1 lg:h-[min(60dvh,32rem)] lg:flex-none")}>
            {typing && !solved && <div style={boardHeight(size, true)} className={cn(BOARD_HEIGHT, "grid flex-1 basis-0")}><SetBoard id={set.id} codes={[...found, ...board.answer.filter((code) => !found.includes(code))]} found={found} solved={false} locale={locale} /></div>}
            {!typing && wide && !solved && <Shelf id={set.id} found={found} total={size} wide locale={locale} />}
            {!typing && !solved && <div className="flex gap-2">{status}{giveUp}</div>}
            {solved && (
              <AnswerDock
                key={`dock-${set.id}`} good={solved.complete} points={solved.earned} streak={practice ? 0 : streak} last={idx + 1 >= total} onNext={advance}
                title={solved.complete ? (de ? `Alle ${size} gefunden!` : `All ${size} found!`) : de ? `${found.length} von ${size} gefunden` : `${found.length} of ${size} found`}
              >
                {wrong.length > 0 && (
                  <ul className="space-y-1" aria-label={de ? "Passt nicht" : "Do not fit"}>
                    {wrong.slice(size > 10 && !wide ? -1 : -3).map((code) => (
                      <li key={code} className="flex items-center gap-2 leading-snug"><X className="h-4 w-4 shrink-0 text-danger" strokeWidth={3} aria-hidden /><FlagImage code={getCountryByCca3(code)!.flag} className="w-6 shrink-0 rounded-[3px]" /><span className="min-w-0">{countryName(getCountryByCca3(code)!, locale)}: {whyNot(set.id, getCountryByCca3(code)!, locale)}</span></li>
                    ))}
                  </ul>
                )}
              </AnswerDock>
            )}
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}

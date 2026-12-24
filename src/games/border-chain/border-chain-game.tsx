"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerDownLeft, Eye, X } from "lucide-react";
import type { Country } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { COUNTRIES, countryName, getCountryByCca3, poolForDifficulty } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { AnswerDock } from "@/components/game/answer-dock";
import { KeyHint, tileClass, useNumberKeys } from "@/components/game/answers";
import { FlagImage } from "@/components/flag-image";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill, TimeBar, TimerPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { countryKey, pickFresh } from "@/games/recent";
import { GameLoadState } from "@/games/load-state";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { matchAnswer } from "@/lib/fuzzy";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { scoreForAnswer } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { dealTiles, neighboursOf, nextStop, refill, specialBorder, type Deal } from "./chain";
import { ChainMap, type MapEvent } from "./chain-map";

const GAME_MS = 60_000;
const WRONG_POINTS = 10;
/** Finds this close together build a combo. */
const COMBO_MS = { choice: 2_600, type: 5_000 };
/** The finished map stays for a moment before the chain moves on. */
const COMPLETE_MS = 1_500;
const REFILL_MS = 420;
const NONE: ReadonlySet<string> = new Set();

const list = (names: string[], de: boolean) => new Intl.ListFormat(de ? "de" : "en", { type: "conjunction" }).format(names);

export function BorderChainGame({ difficulty, mode, roundCount, timed: withClock, practice, seed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const choice = mode !== "type";
  const name = (country: Country) => countryName(country, locale);

  const only = useGameInfo()?.only;
  // Practising mistakes: exactly these countries, one after the other.
  const fixed = useMemo(() => (only ? [...only].flatMap((code) => { const country = getCountryByCca3(code); return country && neighboursOf(country).length ? [country] : []; }) : null), [only]);
  const timed = withClock && !fixed;
  const pool = useMemo(() => poolForDifficulty(difficulty).filter((country) => neighboursOf(country).length > 0), [difficulty]);
  const total = fixed ? fixed.length : roundCount === 0 ? pool.length : Math.min(roundCount, pool.length);

  const [random] = useState(() => createSeededRandom(`${seed ?? newRunSeed()}:borders`));
  const [current, setCurrent] = useState<Country | undefined>(() => fixed?.[0] ?? pickFresh(pool, countryKey, 1, random, recent)[0]);
  const [deal, setDeal] = useState<Deal>(() => (current ? dealTiles(current, difficulty, random) : { tiles: [], queue: [] }));
  const [found, setFound] = useState<ReadonlySet<string>>(NONE);
  const [struck, setStruck] = useState<ReadonlySet<string>>(NONE);
  const [wrong, setWrong] = useState<Country | null>(null);
  const [event, setEvent] = useState<MapEvent | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: "good" | "bad" | "plain"; id: number } | null>(null);
  const [trail, setTrail] = useState<string[]>(() => (current ? [current.flag] : []));
  const [typed, setTyped] = useState("");
  const [timeLeft, setTimeLeft] = useState(GAME_MS);
  const [completed, setCompleted] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  const neighbours = useMemo(() => neighboursOf(current), [current]);
  const complete = neighbours.length > 0 && found.size >= neighbours.length;
  const settled = revealed || complete;

  const { schedule, clearTimers } = useGameTimeouts();
  const inputRef = useRef<HTMLInputElement>(null);
  const run = useRef({ started: Date.now(), score: 0, correct: 0, attempts: 0, streak: 0, best: 0, combo: 0, lastFind: 0, event: 0, finished: false, moving: false, hits: [] as string[], review: [] as ReviewItem[], visited: new Set<string>() });
  // What happened with the current country; refs, because two quick taps can arrive before React renders.
  const round = useRef({ found: new Set<string>(), mistakes: [] as string[], nearMiss: new Set<string>(), closed: false });

  // The clock stands still while the finished map is shown.
  const running = timed && !settled;
  const clock = useRef(GAME_MS);
  useEffect(() => {
    if (!running) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      clock.current -= now - last;
      last = now;
      setTimeLeft(Math.max(0, clock.current));
      if (clock.current <= 0) { clearInterval(timer); finish(); }
    }, 100);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  function say(text: string, tone: "good" | "bad" | "plain") { setNote((old) => ({ text, tone, id: (old?.id ?? 0) + 1 })); }

  /** Writes the current country down for the result list, once. */
  function closeRound(helped: boolean) {
    if (!current || round.current.closed) return;
    round.current.closed = true;
    const missing = neighbours.filter((entry) => !round.current.found.has(entry.cca3)).map(name);
    const { mistakes } = round.current;
    run.current.review.push({
      key: current.cca3, good: !helped && !missing.length && !mistakes.length, answer: name(current), flag: current.flag,
      subject: missing.length
        ? (de ? `${neighbours.length - missing.length} von ${neighbours.length} Nachbarn, es fehlt${missing.length > 1 ? "en" : "e"} ${list(missing, de)}` : `${neighbours.length - missing.length} of ${neighbours.length} neighbours, missing ${list(missing, de)}`)
        : de ? (neighbours.length === 1 ? "der einzige Nachbar" : `alle ${neighbours.length} Nachbarn`) : neighbours.length === 1 ? "its only neighbour" : `all ${neighbours.length} neighbours`,
      picked: mistakes.length ? list(mistakes, de) : undefined,
    });
  }

  function finish() {
    if (run.current.finished) return;
    run.current.finished = true;
    clearTimers();
    // Time ran out in the middle of a country: only a mistake is worth a line there.
    if (round.current.mistakes.length) closeRound(true);
    const { score: points, correct, attempts, best, hits, review, started } = run.current;
    onFinish({
      score: points, correct, total: Math.max(1, attempts, correct), bestStreak: best, durationMs: Date.now() - started,
      mode: timed ? "timed" : mode, countryHits: hits, review, marks: review.map((item) => item.good),
    });
  }

  function moveOn() {
    if (!current || run.current.finished || run.current.moving) return;
    run.current.moving = true;
    clearTimers();
    const done = completed + 1;
    setCompleted(done);
    if (!timed && done >= total) { finish(); return; }
    run.current.visited.add(current.cca3);
    const next = fixed ? fixed[done] : nextStop({ from: current, found: round.current.found, visited: run.current.visited, pool, recent, random });
    round.current = { found: new Set(), mistakes: [], nearMiss: new Set(), closed: false };
    setCurrent(next);
    setDeal(dealTiles(next, difficulty, random));
    setTrail((flags) => [...(neighbours.some((entry) => entry.cca3 === next.cca3) ? flags : []), next.flag].slice(-7));
    setFound(NONE); setStruck(NONE); setWrong(null); setEvent(null); setRevealed(false); setNote(null); setTyped("");
    if (!choice && window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  }
  const moveOnRef = useRef(moveOn);
  useEffect(() => { moveOnRef.current = moveOn; });
  useEffect(() => { run.current.moving = false; }, [current, completed]);

  const missing = (code: string) => neighbours.some((entry) => entry.cca3 === code) && !round.current.found.has(code);

  function hit(country: Country) {
    if (run.current.finished || revealed || !missing(country.cca3)) return;
    const { current: state } = run, now = Date.now();
    round.current.found.add(country.cca3);
    state.combo = now - state.lastFind < COMBO_MS[choice ? "choice" : "type"] ? state.combo + 1 : 1;
    state.lastFind = now;
    state.hits.push(country.cca3);
    state.correct += 1; state.attempts += 1; state.streak += 1;
    state.best = Math.max(state.best, state.streak);
    state.score += scoreForAnswer({ correct: true, difficulty });
    setScore(state.score); setStreak(state.streak);
    setFound(new Set(round.current.found));
    setEvent({ id: ++state.event, code: country.cca3, good: true, combo: state.combo });
    sound.correct(); haptic.tap();
    if (round.current.found.size >= neighbours.length) {
      closeRound(false);
      haptic.success();
      say(de ? (neighbours.length === 1 ? "Gefunden!" : `Alle ${neighbours.length} gefunden!`) : neighbours.length === 1 ? "Found!" : `All ${neighbours.length} found!`, "good");
      clearTimers();
      schedule(() => moveOnRef.current(), COMPLETE_MS);
    } else {
      setNote(null);
      schedule(() => setDeal((old) => refill(old, country.cca3, missing)), REFILL_MS);
    }
  }

  function miss(country: Country) {
    if (run.current.finished || settled || round.current.found.has(country.cca3)) return;
    const { current: state } = run;
    state.attempts += 1; state.streak = 0; state.combo = 0;
    round.current.mistakes.push(name(country));
    setStreak(0);
    setStruck((old) => new Set(old).add(country.cca3));
    setWrong(country);
    say(de ? `${name(country)} grenzt nicht an ${name(current!)}.` : `${name(country)} does not border ${name(current!)}.`, "bad");
    sound.wrong(); haptic.error();
    if (!practice) { state.score = Math.max(0, state.score - WRONG_POINTS); setScore(state.score); }
    schedule(() => setWrong((old) => (old === country ? null : old)), 1600);
    schedule(() => setDeal((old) => refill(old, country.cca3, missing)), 900);
  }

  function pick(code: string | undefined) {
    const country = code && !settled && !struck.has(code) ? getCountryByCca3(code) : undefined;
    if (!country || round.current.found.has(country.cca3)) return;
    if (missing(country.cca3)) hit(country); else miss(country);
  }

  function submit() {
    const guess = typed.trim();
    if (!guess || settled || !current) return;
    const open = neighbours.filter((entry) => !round.current.found.has(entry.cca3));
    const match = open.map((entry) => ({ entry, status: matchAnswer(guess, countryAccepted(entry)).status }));
    const right = match.find(({ status }) => status === "correct");
    if (right) { setTyped(""); hit(right.entry); return; }
    const other = COUNTRIES.find((entry) => matchAnswer(guess, countryAccepted(entry)).status === "correct");
    // One friendly second try for a slip of the pen.
    const near = !other && match.find(({ entry, status }) => status === "near" && !round.current.nearMiss.has(entry.cca3));
    if (near) {
      round.current.nearMiss.add(near.entry.cca3);
      say(de ? "Fast! Prüfe noch einmal die Schreibweise." : "Almost! Check the spelling once more.", "plain");
      return;
    }
    setTyped("");
    if (!other) say(de ? `„${guess}“ kenne ich nicht als Land.` : `“${guess}” is not a country I know.`, "plain");
    else if (round.current.found.has(other.cca3)) say(de ? `${name(other)} hast du schon.` : `You already have ${name(other)}.`, "plain");
    else if (other === current) say(de ? "Das ist das Land selbst." : "That is the country itself.", "plain");
    else {
      const special = specialBorder(current.cca3, other.cca3);
      if (special) say(special[locale], "plain"); else if (!struck.has(other.cca3)) miss(other);
      else say(de ? `${name(other)} war es schon nicht.` : `${name(other)} was already wrong.`, "plain");
    }
  }

  function reveal() {
    if (run.current.finished || settled) return;
    clearTimers();
    run.current.attempts += neighbours.length - round.current.found.size;
    run.current.streak = 0;
    closeRound(true);
    setRevealed(true); setWrong(null); setNote(null); setStreak(0);
    sound.tick();
  }

  useNumberKeys((index) => pick(deal.tiles[index]), choice && !settled);

  if (!current) return <GameLoadState onExit={onExit} empty />;
  const last = !timed && completed + 1 >= total;
  const lacking = neighbours.filter((entry) => !found.has(entry.cca3));
  const done = run.current.review.length;

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.border-chain.name")} onExit={onExit} leave={{ done: Math.max(done, found.size ? 1 : 0), total: timed ? Math.max(done, 1) : total, practice, challenge, onFinish: finish }}>
        {!timed && <RoundPill current={Math.min(total, completed + 1)} total={total} />}
        {!practice && <StreakPill value={streak} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10_000} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      {timed ? <TimeBar left={timeLeft} limit={GAME_MS} paused={settled} /> : <ProgressBar value={(completed + found.size / Math.max(1, neighbours.length)) / total} />}

      <div className="map-stage">
        <div className="area-head">
          <div key={current.cca3} className="prompt-in mx-auto flex max-w-3xl items-center gap-3">
            <FlagImage code={current.flag} alt="" className="w-14 shrink-0 shadow-md lg:w-20" />
            <div className="min-w-0 flex-1">
              <h2 className="text-balance font-display text-[22px] font-bold leading-[1.05] lg:text-3xl">{t("borderchain.prompt", { country: name(current) })}</h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1" role="img" aria-label={t("borderchain.found", { count: found.size, total: neighbours.length })}>
                {neighbours.map((entry, index) => <span key={entry.cca3} className={cn("h-2.5 w-2.5 rounded-full border-2 transition-colors", index < found.size ? "border-success bg-success" : revealed ? "border-amber-500 bg-amber-400" : "border-primary/45")} />)}
                <span aria-hidden className="ml-1 text-[13px] font-semibold leading-none text-muted-foreground">{found.size} {de ? "von" : "of"} {neighbours.length}</span>
              </div>
            </div>
            <Button variant="ghost" size="icon" disabled={settled} title={t("refresh.border.reveal")} aria-label={t("refresh.border.reveal")} onClick={reveal}><Eye className="h-5 w-5" aria-hidden /></Button>
          </div>
        </div>

        <div className="area-map map-sea">
          <ChainMap country={current} neighbours={neighbours} found={found} revealed={revealed} hints={difficulty !== "hard" || settled} event={event} wrong={wrong} trail={trail} />
          <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-8 top-2.5 z-10 flex justify-center">
            {note && (
              <span key={note.id} className={cn("rounded-2xl px-3.5 py-2 text-center text-sm font-semibold leading-tight shadow-lg", note.tone === "good" ? "dock-in bg-success text-white dark:text-emerald-950" : note.tone === "bad" ? "animate-shake bg-danger text-white dark:text-red-950" : "dock-in bg-card text-foreground")}>{note.text}</span>
            )}
          </div>
        </div>

        <div className="area-panel grid content-start [&>*]:[grid-area:1/1]">
          {choice ? (
            <div role="group" aria-label={de ? "Welche Länder grenzen an?" : "Which countries share a border?"} className={cn("grid auto-rows-fr grid-cols-2 gap-2 lg:grid-cols-1", revealed && "invisible")}>
              {deal.tiles.map((code, index) => {
                const option = getCountryByCca3(code);
                if (!option) return null;
                const has = found.has(code), out = struck.has(code);
                return (
                  <button key={code} type="button" disabled={settled || has || out} onClick={() => pick(code)} className={cn(tileClass(has ? "right" : out ? (wrong?.cca3 === code ? "wrong" : "rest") : "open"), "min-h-12 py-1.5 text-sm lg:min-h-13 lg:text-[15px]", has && "border-success/40 bg-success/15 text-foreground dark:text-foreground")}>
                    <KeyHint index={index} plain={out && wrong?.cca3 === code} />
                    <FlagImage code={option.flag} className="w-7 shrink-0 rounded-[3px]" />
                    <span className={cn("min-w-0 flex-1 hyphens-auto break-words", out && wrong?.cca3 !== code && "line-through")}>{name(option)}</span>
                    {has && <Check className="h-4.5 w-4.5 shrink-0 text-success" strokeWidth={3} aria-label={t("common.correct")} />}
                    {out && <X className="h-4.5 w-4.5 shrink-0" strokeWidth={3} aria-label={t("common.wrong")} />}
                  </button>
                );
              })}
            </div>
          ) : (
            <form className={cn("flex flex-wrap gap-2", revealed && "invisible")} onSubmit={(formEvent) => { formEvent.preventDefault(); submit(); }}>
              <input
                ref={inputRef} value={typed} onChange={(change) => setTyped(change.target.value)} readOnly={complete} aria-label={t("type.placeholder")} placeholder={t("type.placeholder")}
                autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="go" spellCheck={false}
                className="h-14 min-w-0 flex-1 rounded-2xl border-2 border-border bg-card px-4 text-lg font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-primary"
              />
              <Button type="submit" size="lg" className="h-14 rounded-2xl px-4" disabled={settled || !typed.trim()} aria-label={t("type.submit")}><CornerDownLeft className="h-5 w-5" aria-hidden /></Button>
              {/* The map names only the last find on a phone; next to a large map there is room for all of them. */}
              <ul className="hidden w-full flex-wrap gap-x-4 gap-y-2.5 pt-2 text-[15px] font-semibold lg:flex">
                {[...found].flatMap((code) => { const entry = getCountryByCca3(code); return entry ? [<li key={code} className="tile-pop flex items-center gap-2"><FlagImage code={entry.flag} className="w-8 shrink-0 rounded-[3px]" />{name(entry)}</li>] : []; })}
              </ul>
            </form>
          )}
          {revealed && (
            <AnswerDock
              key={current.cca3} good={false} className="self-end lg:self-start" title={de ? `${found.size} von ${neighbours.length} gefunden` : `${found.size} of ${neighbours.length} found`}
              last={last} onNext={moveOn}
            >
              <p className="text-sm">{de ? (lacking.length > 1 ? "Diese Nachbarn haben gefehlt:" : "Dieser Nachbar hat gefehlt:") : lacking.length > 1 ? "These neighbours were missing:" : "This neighbour was missing:"}</p>
              <ul className="flex flex-wrap gap-x-3.5 gap-y-2 text-[15px] font-bold leading-tight text-foreground">
                {lacking.map((entry) => <li key={entry.cca3} className="flex items-center gap-1.5"><FlagImage code={entry.flag} className="w-7 shrink-0 rounded-[3px]" />{name(entry)}</li>)}
              </ul>
            </AnswerDock>
          )}
        </div>
      </div>
    </div>
  );
}

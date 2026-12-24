"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig, useReducedMotion } from "framer-motion";
import { Check, Clock, Copy, Eye, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, ScorePill } from "@/components/game/hud";
import { LocatorGlobe, preloadLocator } from "@/components/game/locator-globe";
import type { ReviewItem } from "@/components/game/review";
import { FlagImage } from "@/components/flag-image";
import { countryName, poolForDifficulty } from "@/data/countries";
import { capitalLabel } from "@/games/aliases";
import { GameLoadState } from "@/games/load-state";
import { useArrowGrid } from "@/games/nameall/arrow-grid";
import { useWide } from "@/games/nameall/use-wide";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import type { Country, Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { CardTable, Collection, PairSheet } from "./cards";
import { atlasMatchPoints, buildAtlasMatchBoards } from "./generator";
import { newBoardState, peek, turnCard } from "./turns";

/** How long the second card is shown at least before the next tap may turn it back. */
const LOOK_MS = 700;
/** A found pair stays this long before it flies to the collection. */
const FLY_MS = 950;

type News =
  | { kind: "start" | "next" }
  | { kind: "peek"; ms: number }
  | { kind: "one"; country: Country; face: "flag" | "label" }
  | { kind: "miss"; slip?: Country; known?: "partner" | "second" }
  | { kind: "match"; country: Country; earned: number; streak: number };

const CHIP = "flex min-h-7 items-center gap-1 rounded-full bg-muted px-2 text-[13px] font-bold tabular-nums text-foreground sm:min-h-8 sm:px-3 sm:text-sm";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Seconds on this board. They rest while a finished board is read. */
function useSeconds(resting: boolean, board: number) {
  const [state, setState] = useState({ board, seconds: 0 });
  useEffect(() => {
    if (resting) return;
    const timer = setInterval(() => setState((old) => ({ board, seconds: old.board === board ? old.seconds + 1 : 1 })), 1000);
    return () => clearInterval(timer);
  }, [resting, board]);
  return state.board === board ? state.seconds : 0;
}

export function AtlasMatchGame({ difficulty, roundCount, practice, seed, recent, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de", easy = difficulty === "easy";
  const only = useGameInfo()?.only;
  const wide = useWide();
  const still = useReducedMotion();
  const [runSeed] = useState(() => seed ?? newRunSeed());
  const boards = useMemo(() => buildAtlasMatchBoards(poolForDifficulty(difficulty), difficulty, roundCount, runSeed, recent, only), [difficulty, roundCount, runSeed, recent, only]);
  const total = useMemo(() => boards.reduce((sum, entry) => sum + entry.countries.length, 0), [boards]);

  const [at, setAt] = useState(0);
  const [table, setTable] = useState(newBoardState);
  const [gone, setGone] = useState<readonly string[]>([]);
  const [news, setNews] = useState<News>({ kind: "start" });
  const [peeked, setPeeked] = useState<"no" | "now" | "yes">("no");
  const [score, setScore] = useState(0);
  const [matched, setMatched] = useState(0);
  const [done, setDone] = useState(false);

  const run = useRef({ startedAt: Date.now(), table, shownAt: 0, queued: undefined as ReturnType<typeof setTimeout> | undefined, peeking: false, score: 0, before: 0, slips: 0, streak: 0, best: 0, marks: [] as boolean[], review: [] as ReviewItem[], hits: [] as string[], finished: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const { schedule, clearTimers } = useGameTimeouts();
  const seconds = useSeconds(done, at);
  const board = boards[at], last = at + 1 === boards.length;

  useEffect(preloadLocator, []);
  useArrowGrid("[data-cell]", !done);
  useEffect(() => { if (!document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [at]);

  if (!board) return <GameLoadState empty onExit={onExit} />;

  const reviewOf = (country: Country, slips: number): ReviewItem => {
    const capital = capitalLabel(country, locale), tries = slips ? (de ? `${slips} Fehlversuch${slips > 1 ? "e" : ""}` : `${slips} missed ${slips > 1 ? "tries" : "try"}`) : "";
    return { key: country.cca3, good: !slips, answer: countryName(country, locale), subject: [capital && `${de ? "Hauptstadt" : "Capital"} ${capital}`, tries].filter(Boolean).join(", "), flag: country.flag };
  };

  function turn(id: string) {
    const state = run.current;
    if (state.finished || state.peeking || done) return;
    clearTimeout(state.queued);
    const wait = state.table.open.length === 2 ? state.shownAt + LOOK_MS - Date.now() : 0;
    if (wait > 0) { state.queued = schedule(() => turn(id), wait); return; }
    const [next, outcome] = turnCard(board, state.table, id);
    if (outcome.kind === "ignored") return;
    state.table = next;
    setTable(next);
    const reveal = still ? 0 : 260;
    if (outcome.kind === "closed") { haptic.tap(); setNews({ kind: "next" }); return; }
    if (outcome.kind === "opened") {
      const card = board.cards.find((entry) => entry.id === id)!;
      haptic.tap(); sound.tick();
      setNews({ kind: "one", country: card.country, face: card.face });
      return;
    }
    state.shownAt = Date.now();
    if (outcome.kind === "miss") {
      if (outcome.slip) { state.slips++; state.streak = 0; state.marks.push(false); schedule(() => { sound.wrong(); haptic.error(); }, reveal); } else { haptic.tap(); sound.tick(); }
      setNews(outcome);
      return;
    }
    const { country } = outcome, slips = next.slips[country.cca3] ?? 0, earned = practice ? 0 : atlasMatchPoints(slips);
    state.score += earned; state.streak++; state.best = Math.max(state.best, state.streak);
    state.marks.push(true); state.hits.push(country.cca3); state.review.push(reviewOf(country, slips));
    setScore(state.score);
    setMatched(state.hits.length);
    setNews({ kind: "match", country, earned, streak: state.streak });
    schedule(() => { sound.correct(); haptic.success(); }, reveal);
    leaveCards(country.cca3, next.solved);
    schedule(() => setGone((old) => [...old, country.cca3]), FLY_MS);
    if (next.solved.length === board.countries.length) schedule(() => setDone(true), FLY_MS + 420);
  }

  /** The focused pair is about to leave the table: go on with the closest card. */
  function leaveCards(code: string, solved: readonly string[]) {
    const from = document.activeElement?.closest<HTMLElement>("[data-card]");
    const codeOf = (card: HTMLElement) => board.cards[Number(card.dataset.card)].country.cca3;
    if (!from || codeOf(from) !== code) return;
    const start = from.getBoundingClientRect();
    const next = [...document.querySelectorAll<HTMLElement>("[data-card]")].filter((card) => !solved.includes(codeOf(card)))
      .map((card) => { const box = card.getBoundingClientRect(); return { card, far: Math.hypot(box.left - start.left, box.top - start.top) }; }).sort((a, b) => a.far - b.far)[0];
    (next?.card ?? heading.current)?.focus({ preventScroll: true });
  }

  function showAll() {
    const state = run.current;
    if (state.finished || peeked !== "no" || done) return;
    clearTimeout(state.queued);
    state.peeking = true;
    state.table = peek(board, state.table);
    setTable(state.table);
    setPeeked("now");
    const ms = 900 + 130 * (board.cards.length - 2 * state.table.solved.length);
    setNews({ kind: "peek", ms });
    haptic.tap(); sound.tick();
    schedule(() => { state.peeking = false; setPeeked("yes"); setNews({ kind: "next" }); }, ms);
  }

  function finish() {
    const state = run.current;
    if (state.finished) return;
    state.finished = true;
    clearTimers();
    // Leaving early: pairs looked for in vain belong on the list, too.
    const open = board.countries.filter((country) => state.table.slips[country.cca3] && !state.table.solved.includes(country.cca3));
    onFinish({ score: state.score, correct: state.hits.length, total: state.hits.length + state.slips, bestStreak: state.best, durationMs: Math.max(500, Date.now() - state.startedAt), mode: "choice", marks: state.marks, countryHits: state.hits, review: [...state.review, ...open.map((country) => reviewOf(country, state.table.slips[country.cca3]))] });
  }

  function next() {
    const state = run.current;
    haptic.tap();
    if (last) { finish(); return; }
    clearTimers();
    state.table = newBoardState();
    state.before = state.score;
    setTable(state.table); setGone([]); setNews({ kind: "start" }); setPeeked("no"); setDone(false); setAt(at + 1);
  }

  const mistakes = Object.values(table.slips).reduce((sum, value) => sum + value, 0);
  const notes = done ? [...new Set(board.countries.map((country) => getFlagPolicyNote(country.flag, locale)).filter(Boolean))] : [];
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.atlas-match.name")} onExit={onExit} leave={{ done: matched, total, practice, onFinish: finish }}>
        <span aria-label={de ? `${matched} von ${total} Paaren` : `${matched} of ${total} pairs`} className={cn(CHIP, "order-1")}><span>{matched}<span className="font-semibold text-muted-foreground">/{total}</span></span></span>
        <span key={table.moves} aria-label={de ? `${table.moves} Züge auf diesem Feld` : `${table.moves} turns on this board`} className={cn(CHIP, "order-2", table.moves > 0 && "tile-pop")}><Copy className="h-3.5 w-3.5" aria-hidden />{table.moves}</span>
        <span role="timer" aria-label={`${de ? "Zeit auf diesem Feld" : "Time on this board"}: ${clock(seconds)}`} className={cn(CHIP, "order-4")}><Clock className="h-3.5 w-3.5" aria-hidden />{clock(seconds)}</span>
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={matched / Math.max(1, total)} />
      <MotionConfig reducedMotion="user">
        <div className="play-stage sm:max-lg:landscape:max-w-[56rem]! sm:max-lg:landscape:flex-row! sm:max-lg:landscape:gap-6">
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-2.5 flex min-h-11 items-center justify-between gap-3 lg:mb-4 lg:h-16">
              <div className="min-w-0">
                <h2 ref={heading} tabIndex={-1} className="font-display text-[22px] font-bold leading-tight outline-none lg:text-4xl">{easy ? (de ? "Flaggen und Länder" : "Flags and countries") : de ? "Flaggen und Hauptstädte" : "Flags and capitals"}</h2>
                {boards.length > 1 && <p className="text-[13px] text-muted-foreground lg:text-base">{de ? `Feld ${at + 1} von ${boards.length}` : `Board ${at + 1} of ${boards.length}`}</p>}
              </div>
              {!done && (
                <button type="button" onClick={showAll} disabled={peeked !== "no"} aria-label={de ? "Einmal kurz alle Karten zeigen" : "Show all cards once"} title={de ? "Zeigt einmal pro Feld kurz alle Karten" : "Shows all cards for a moment, once per board"} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-primary/12 px-4 text-[15px] font-bold text-primary transition-[background-color,scale] hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 disabled:cursor-default disabled:bg-muted disabled:text-muted-foreground disabled:active:scale-100 lg:min-h-12 lg:text-lg">
                  <Eye className="h-4.5 w-4.5 lg:h-5 lg:w-5" aria-hidden />{de ? "Spicken" : "Peek"}
                </button>
              )}
            </div>
            {done
              ? <PairSheet board={board} order={gone} slips={table.slips} practice={practice} locale={locale} />
              : <CardTable key={board.id} board={board} open={table.open} solved={table.solved} gone={gone} slip={news.kind === "miss" && !!news.slip} showAll={peeked === "now"} easy={easy} locale={locale} onTurn={turn} />}
          </div>
          <div className="flex min-w-0 flex-col gap-3 pt-3 sm:max-lg:landscape:w-[19rem] sm:max-lg:landscape:justify-end lg:min-h-[calc(min(66dvh,36rem)+5rem)] lg:flex-col-reverse lg:justify-end lg:gap-4 lg:pt-20">
            {done ? (
              <AnswerDock good title={mistakes ? (de ? "Feld geschafft!" : "Board cleared!") : de ? "Gutes Gedächtnis!" : "Great memory!"} points={score - run.current.before} last={last} onNext={next} nextLabel={last ? undefined : de ? "Nächstes Feld" : "Next board"}>
                <dl className="grid grid-cols-3 gap-2 text-center lg:gap-3">
                  {[[de ? "Züge" : "Turns", table.moves], [de ? "Fehler" : "Mistakes", mistakes], [de ? "Zeit" : "Time", clock(seconds)]].map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse rounded-xl bg-muted/70 px-2 py-1.5 lg:rounded-2xl lg:py-3"><dt className="text-xs lg:text-sm">{label}</dt><dd className="font-display text-xl font-bold leading-tight tabular-nums text-foreground lg:text-3xl">{value}</dd></div>
                  ))}
                </dl>
                {notes.map((note) => <p key={note}>{note}</p>)}
              </AnswerDock>
            ) : <>
              <Collection board={board} gone={gone} easy={easy} wide={wide} locale={locale} />
              <NewsCard news={news} easy={easy} practice={practice} locale={locale} />
            </>}
          </div>
        </div>
      </MotionConfig>
    </div>
  );
}

/** One line about the last turn: what lies open, why it was no pair, or what was found. */
function NewsCard({ news, easy, practice, locale }: { news: News; easy: boolean; practice: boolean; locale: Locale }) {
  const de = locale === "de";
  const [title, detail] = ((): [string, string?] => {
    switch (news.kind) {
      case "start": return de ? ["Decke zwei Karten auf", "Entdecken ist frei, Vergessen kostet Punkte."] : ["Turn over two cards", "Exploring is free, forgetting costs points."];
      case "next": return de ? ["Weiter geht’s", "Decke zwei Karten auf."] : ["Go on", "Turn over two cards."];
      case "peek": return de ? ["Schau genau hin!", "Ab jetzt kostet jeder Fehlversuch Punkte."] : ["Look closely!", "From now on every miss costs points."];
      case "one": return news.face === "label"
        ? [easy ? countryName(news.country, locale) : capitalLabel(news.country, locale), de ? "Wo liegt die Flagge dazu?" : "Where is its flag?"]
        : [de ? "Eine Flagge" : "A flag", easy ? (de ? "Zu welchem Land gehört sie?" : "Which country does it belong to?") : de ? "Wie heißt die Hauptstadt dazu?" : "What is the capital?"];
      case "miss": {
        const name = news.slip && countryName(news.slip, locale);
        if (!news.slip) return de ? ["Kein Paar", "Merke dir beide und decke die nächste Karte auf."] : ["Not a pair", "Remember both, then turn the next card."];
        return [de ? "Kein Paar" : "Not a pair", news.known === "partner" ? (de ? `Die zweite Karte zu ${name} lag schon einmal offen.` : `The other card for ${name} had been open before.`) : de ? "Die zweite Karte kanntest du schon." : "You had seen the second card before."];
      }
      case "match": return [countryName(news.country, locale), `${de ? "Hauptstadt" : "Capital"} ${capitalLabel(news.country, locale)}`];
    }
  })();
  const good = news.kind === "match", bad = news.kind === "miss" && !!news.slip;
  return (
    <div role="status" aria-live="polite" className={cn("relative flex min-h-[4.6rem] items-center gap-3 overflow-hidden rounded-2xl border-2 bg-card px-3.5 py-2 transition-colors lg:min-h-28 lg:rounded-3xl lg:px-5", good ? "border-success" : bad ? "border-danger/70" : "border-transparent shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)] dark:border-border dark:shadow-none")}>
      {news.kind === "match"
        ? <FlagImage code={news.country.flag} className="w-12 shrink-0 rounded-[5px] lg:w-16" />
        : news.kind === "miss" && <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-white", bad ? "bg-danger dark:text-red-950" : "bg-amber-600 dark:bg-amber-400 dark:text-amber-950")}><X className="h-5 w-5" strokeWidth={3} aria-hidden /></span>}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 font-display text-lg font-bold leading-tight lg:text-2xl">{good && <Check className="h-5 w-5 shrink-0 text-success" strokeWidth={3.2} aria-hidden />}{title}{news.kind === "match" && !practice && <span className="text-[15px] tabular-nums text-success lg:text-lg">+{formatNumber(news.earned, locale)}</span>}</span>
        {detail && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground lg:text-[15px]">{detail}</span>}
        {news.kind === "match" && news.streak > 2 && <span className="block text-[13px] font-bold text-orange-700 lg:text-[15px] dark:text-orange-300">{de ? `${news.streak} ohne Fehler` : `${news.streak} without a mistake`}</span>}
      </span>
      {news.kind === "peek" && <span aria-hidden className="absolute inset-x-0 bottom-0 h-1.5 origin-right bg-primary motion-reduce:hidden" style={{ animation: `dock-fill ${news.ms}ms linear reverse forwards` }} />}
      {news.kind === "match" && news.country.latlng && <LocatorGlobe ccn3={news.country.ccn3} at={news.country.latlng} size={64} className="-my-1 shrink-0" />}
    </div>
  );
}

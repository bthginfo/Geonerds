"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Reorder, useReducedMotion } from "framer-motion";
import { Building2, Check, ChevronDown, ChevronUp, Coins, GripVertical, LandPlot, Users, Waypoints, X, type LucideIcon } from "lucide-react";
import type { Country, Locale } from "@/lib/types";
import type { PlayHandlers } from "@/components/game/game-shell";
import { poolForDifficulty, countryName } from "@/data/countries";
import { AnswerDock } from "@/components/game/answer-dock";
import { BoxFlag } from "@/games/jigsaw/box-flag";
import { usePracticeRounds } from "@/components/game/game-help";
import { GameTopBar, ProgressBar, ScorePill, StreakPill, RoundPill, TimerPill } from "@/components/game/hud";
import type { ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { BASE_POINTS, DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import { sound } from "@/lib/sound";
import { formatNumber, cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { GameLoadState } from "@/games/load-state";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { createSeededRandom } from "@/lib/random";
import { generateRankingRounds, rankingKey, rankingValue, type RankingMetric as Metric, type RankingRound } from "./generator";

const PER_ROUND_BUDGET_MS = 16_000;
/** First the bars grow, then misplaced countries glide to their place, then the result comes up. */
const GLIDE_MS = 850;
const DOCK_MS = 1_250;

interface Words { title: string; note: string; top: string; bottom: string; more: (times: string) => string }
const METRICS: Record<Metric, { icon: LucideIcon; de: Words; en: Words }> = {
  population: {
    icon: Users,
    de: { title: "Einwohner", note: "Wo leben die meisten Menschen?", top: "Meiste Einwohner", bottom: "Wenigste Einwohner", more: (x) => `${x}-mal so viele Einwohner wie` },
    en: { title: "Population", note: "Where do the most people live?", top: "Most people", bottom: "Fewest people", more: (x) => `${x} times as many people as` },
  },
  area: {
    icon: LandPlot,
    de: { title: "Fläche", note: "Welches Land ist am größten?", top: "Größtes Land", bottom: "Kleinstes Land", more: (x) => `${x}-mal so groß wie` },
    en: { title: "Area", note: "Which country is the largest?", top: "Largest", bottom: "Smallest", more: (x) => `${x} times the size of` },
  },
  gdp: {
    icon: Coins,
    de: { title: "Wirtschaftsleistung", note: "Bruttoinlandsprodukt in US-Dollar", top: "Größte Wirtschaft", bottom: "Kleinste Wirtschaft", more: (x) => `${x}-mal so viel Wirtschaftsleistung wie` },
    en: { title: "Size of the economy", note: "Gross domestic product in US dollars", top: "Biggest economy", bottom: "Smallest economy", more: (x) => `${x} times the economic output of` },
  },
  density: {
    icon: Building2,
    de: { title: "Bevölkerungsdichte", note: "Menschen pro Quadratkilometer", top: "Am dichtesten besiedelt", bottom: "Am dünnsten besiedelt", more: (x) => `${x}-mal so dicht besiedelt wie` },
    en: { title: "Population density", note: "People per square kilometre", top: "Most crowded", bottom: "Least crowded", more: (x) => `${x} times as densely populated as` },
  },
  neighbors: {
    icon: Waypoints,
    de: { title: "Nachbarländer", note: "Wie viele Länder grenzen an?", top: "Meiste Nachbarn", bottom: "Wenigste Nachbarn", more: (x) => (x === "1" ? "ein Nachbarland mehr als" : `${x} Nachbarländer mehr als`) },
    en: { title: "Neighbouring countries", note: "How many countries share a border?", top: "Most neighbours", bottom: "Fewest neighbours", more: (x) => (x === "1" ? "one more neighbour than" : `${x} more neighbours than`) },
  },
};

function fmt(v: number, m: Metric, locale: Locale): string {
  const lang = locale === "de" ? "de-DE" : "en-US";
  if (m === "gdp") return new Intl.NumberFormat(lang, { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(v);
  const text = v >= 1e6 ? new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(v) : formatNumber(v, locale);
  return m === "area" ? `${text} km²` : m === "density" ? `${text}/km²` : text;
}

/** The largest value is always on top: the list reads like a chart. */
const solutionOf = (round: RankingRound) => (round.dir === "desc" ? round.sorted : [...round.sorted].reverse());
const keyOf = (round: RankingRound) => rankingKey(round.metric, round.items);
/** Bar lengths while nothing is known yet: they say which end is which. */
const guessShare = (index: number, size: number) => 1 - (index * 0.78) / Math.max(1, size - 1);

export function RankingGame({ difficulty, roundCount, timed, scope, practice, seed, recent, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const name = (country: Country) => countryName(country, locale);
  const still = useReducedMotion();

  const allRounds = useMemo(() => {
    const base = poolForDifficulty(difficulty).filter((country) => !scope || country.region === scope);
    return generateRankingRounds(base, difficulty, roundCount || 10, seed ? createSeededRandom(seed) : Math.random, recent);
  }, [difficulty, roundCount, scope, seed, recent]);
  const rounds = usePracticeRounds(allRounds, keyOf);
  const total = rounds.length;

  const [idx, setIdx] = useState(0);
  const round = rounds[idx] as RankingRound | undefined;
  const [order, setOrder] = useState<Country[]>(() => rounds[0]?.items ?? []);
  /** The player's order once it is handed in. */
  const [given, setGiven] = useState<Country[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  /** The list now shows the right order. */
  const [solved, setSolved] = useState(false);
  const [showDock, setShowDock] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [earned, setEarned] = useState(0);
  const [spoken, setSpoken] = useState("");
  const answered = given !== null;

  const { schedule, clearTimers } = useGameTimeouts();
  const run = useRef({ started: Date.now(), score: 0, correct: 0, best: 0, finished: false, moving: false, hits: [] as string[], review: [] as ReviewItem[] });
  const dragged = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const refocus = useRef<string | null>(null);

  // The clock stands still while the solution is shown.
  const budget = total * PER_ROUND_BUDGET_MS;
  const clock = useRef(budget);
  const [timeLeft, setTimeLeft] = useState(budget);
  useEffect(() => {
    if (!timed || answered) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      clock.current -= now - last;
      last = now;
      setTimeLeft(Math.max(0, clock.current));
      if (clock.current <= 0) { clearInterval(timer); finish(); }
    }, 200);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, answered]);

  function finish() {
    if (run.current.finished) return;
    run.current.finished = true;
    clearTimers();
    const { score: points, correct, best, hits, review, started } = run.current;
    onFinish({
      score: points, correct, total: review.length || total, bestStreak: best, durationMs: Date.now() - started,
      mode: "rank", countryHits: hits, review, marks: review.map((item) => item.good),
    });
  }

  // A row that was moved with the keyboard keeps the focus.
  useLayoutEffect(() => {
    if (!refocus.current) return;
    listRef.current?.querySelector<HTMLElement>(`[data-code="${refocus.current}"]`)?.focus({ preventScroll: true });
    refocus.current = null;
  }, [order]);

  if (!round) return <GameLoadState onExit={onExit} empty />;
  const words = METRICS[round.metric][locale], Icon = METRICS[round.metric].icon;
  const solution = solutionOf(round);
  const size = solution.length;
  const largest = rankingValue(solution[0], round.metric);
  const spots = given ? given.filter((country, index) => country === solution[index]).length : 0;
  const perfect = spots === size;
  const last = idx + 1 >= total;

  function move(country: Country, by: -1 | 1, focus = false) {
    if (answered) return;
    const from = order.indexOf(country), to = from + by;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[from], next[to]] = [next[to], next[from]];
    if (focus) refocus.current = country.cca3;
    setOrder(next);
    haptic.tap();
    setSpoken(de ? `${name(country)}, Platz ${to + 1} von ${size}` : `${name(country)}, place ${to + 1} of ${size}`);
  }

  function submit() {
    if (!round || run.current.finished || answered) return;
    const right = order.filter((country, index) => country === solution[index]).length;
    const good = right === size, points = Math.round((right / size) * BASE_POINTS * DIFFICULTY_MULTIPLIER[difficulty]);
    run.current.score += points;
    run.current.review.push({
      key: keyOf(round), good, answer: `${words.title}: ${solution.map(name).join(", ")}`, picked: good ? undefined : order.map(name).join(", "),
    });
    setScore(run.current.score);
    setEarned(points);
    setSelected(null);
    setGiven(order);
    if (good) {
      run.current.correct += 1;
      run.current.hits.push(...solution.map((country) => country.cca3));
      run.current.best = Math.max(run.current.best, streak + 1);
      setStreak(streak + 1);
      sound.correct(); haptic.success();
    } else {
      setStreak(0);
      sound.wrong(); haptic.error();
      schedule(() => { setOrder(solution); setSolved(true); }, GLIDE_MS);
    }
    schedule(() => setShowDock(true), DOCK_MS);
  }

  function next() {
    if (run.current.finished || !answered || run.current.moving) return;
    if (last) { finish(); return; }
    run.current.moving = true;
    clearTimers();
    setOrder(rounds[idx + 1].items);
    setIdx(idx + 1);
    setGiven(null); setSolved(false); setShowDock(false); setSpoken("");
    run.current.moving = false;
  }

  // Two countries whose order says the most: the worst mix-up, or first against last.
  const swapped = given && !perfect ? given.flatMap((a, i) => given.slice(i + 1).map((b) => [a, b] as const)).filter(([a, b]) => solution.indexOf(a) > solution.indexOf(b))
    .map(([a, b]) => ({ low: a, high: b, times: rankingValue(b, round.metric) / rankingValue(a, round.metric) })).sort((a, b) => b.times - a.times)[0] : undefined;
  const pair = swapped ?? { high: solution[0], low: solution[size - 1], times: largest / rankingValue(solution[size - 1], round.metric) };
  const gap = round.metric === "neighbors" ? rankingValue(pair.high, round.metric) - rankingValue(pair.low, round.metric) : pair.times;
  const times = new Intl.NumberFormat(de ? "de-DE" : "en-US", { maximumFractionDigits: gap < 10 ? 1 : 0 }).format(gap);

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.ranking.name")} onExit={onExit} leave={{ done: idx + Number(answered), total, practice, challenge, onFinish: finish }}>
        <RoundPill current={idx + 1} total={total} />
        {!practice && <StreakPill value={streak} />}
        {timed && <TimerPill ms={timeLeft} danger={timeLeft < 10_000} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={(idx + Number(answered)) / total} />

      <div className="play-stage lg:content-center lg:!gap-y-7">
        <div key={idx} className="prompt-in mb-2 flex items-center gap-3 lg:col-start-2 lg:row-start-1 lg:mb-0 lg:items-start lg:self-end">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground lg:h-14 lg:w-14"><Icon className="h-6 w-6 lg:h-7 lg:w-7" aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="text-balance font-display text-[26px] font-bold leading-none lg:text-4xl">{words.title}</h2>
            <p className="mt-1 text-sm leading-snug text-muted-foreground lg:text-base">{words.note}</p>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-center lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <EndLabel>{words.top}</EndLabel>
          <Reorder.Group ref={listRef} axis="y" values={order} onReorder={(next) => { if (!answered) { setOrder(next); haptic.tap(); } }} aria-label={de ? "Reihenfolge, größter Wert oben" : "Order, largest value on top"} className={cn("my-1.5 grid min-h-0 auto-rows-fr gap-1.5 lg:gap-2.5", size === 3 ? "max-h-[17.5rem]" : size === 4 ? "max-h-[22rem]" : "max-h-[26rem]", "flex-1 lg:h-[27rem] lg:max-h-none lg:flex-none")}>
            {order.map((country, index) => {
              const place = solution.indexOf(country), mine = given?.indexOf(country) ?? index;
              // Once the countries stand in the right order, red would be wrong: the number says where they belong.
              const right = answered && mine === place, moved = solved && !right, wrong = answered && !right && !moved;
              const share = answered ? Math.max(0.012, rankingValue(country, round.metric) / largest) : guessShare(index, size);
              const active = selected === country.cca3 && !answered;
              return (
                <Reorder.Item
                  key={country.cca3} value={country} dragListener={!answered}
                  onDragStart={() => { dragged.current = true; setSelected(country.cca3); }}
                  onDragEnd={() => { setTimeout(() => { dragged.current = false; }, 0); }}
                  whileDrag={{ scale: 1.03, zIndex: 20 }}
                  transition={still ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                  className={cn(
                    "relative flex min-h-11 select-none items-center overflow-hidden rounded-2xl border-2 bg-card shadow-[0_1px_2px_oklch(0.2_0.02_255/.08),0_5px_14px_-8px_oklch(0.2_0.02_255/.3)] dark:shadow-none",
                    !answered && "cursor-grab active:cursor-grabbing",
                    right ? "border-success" : wrong ? "border-danger" : active ? "border-primary" : "border-transparent hover:border-primary/40 dark:border-border",
                  )}
                >
                  <span aria-hidden className={cn("absolute inset-y-0 left-0 w-full origin-left transition-transform ease-out", answered ? "duration-700" : "duration-300", right ? "bg-success/25" : wrong ? "bg-danger/20" : "bg-primary/14")} style={{ transform: `scaleX(${share})` }} />
                  <button
                    type="button" data-code={country.cca3} disabled={answered}
                    onClick={() => { if (!dragged.current) setSelected(active ? null : country.cca3); }}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); setSelected(country.cca3); move(country, event.key === "ArrowUp" ? -1 : 1, true); }
                    }}
                    aria-label={de ? `${name(country)}, Platz ${index + 1} von ${size}. Mit den Pfeiltasten verschieben.` : `${name(country)}, place ${index + 1} of ${size}. Move with the arrow keys.`}
                    className="absolute inset-0 cursor-[inherit] rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  />
                  <span className="pointer-events-none relative flex min-w-0 flex-1 items-center gap-3 px-3 lg:gap-4 lg:px-4">
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-xl font-bold leading-none", right ? "bg-success text-white dark:text-emerald-950" : wrong ? "bg-danger text-white dark:text-red-950" : "text-primary")}>
                      {right ? <Check className="h-4.5 w-4.5" strokeWidth={3.2} aria-hidden /> : wrong ? <X className="h-4.5 w-4.5" strokeWidth={3.2} aria-hidden /> : index + 1}
                    </span>
                    <BoxFlag code={country.flag} width={46} height={34} />
                    <span className="line-clamp-2 min-w-0 flex-1 hyphens-auto break-words text-[16px] font-bold leading-tight lg:text-lg">{name(country)}</span>
                    {answered && (
                      <span className="tile-pop shrink-0 text-right">
                        <span className="block font-display text-lg font-bold leading-tight tabular-nums lg:text-xl">{fmt(rankingValue(country, round.metric), round.metric, locale)}</span>
                        {moved && <span className="block text-xs font-semibold leading-tight text-danger">{de ? `bei dir Platz ${mine + 1}` : `you said ${mine + 1}`}</span>}
                      </span>
                    )}
                    {!answered && !active && <GripVertical className="h-5 w-5 shrink-0 text-muted-foreground/60" aria-hidden />}
                  </span>
                  {active && (
                    <span className="relative flex shrink-0 items-center pr-1.5">
                      {([[-1, ChevronUp, index === 0, de ? "nach oben" : "move up"], [1, ChevronDown, index === size - 1, de ? "nach unten" : "move down"]] as const).map(([by, Arrow, off, label]) => (
                        <button key={by} type="button" tabIndex={-1} disabled={off} aria-label={`${name(country)}: ${label}`} onPointerDown={(event) => event.stopPropagation()} onClick={() => move(country, by)} className="grid h-11 w-11 place-items-center rounded-xl text-primary hover:bg-primary/12 disabled:opacity-25"><Arrow className="h-6 w-6" aria-hidden /></button>
                      ))}
                    </span>
                  )}
                </Reorder.Item>
              );
            })}
          </Reorder.Group>
          <EndLabel>{words.bottom}</EndLabel>
        </div>

        {/* As high as the result, so the list keeps its size when that comes up. */}
        <div className="mt-2 grid min-h-[9.6rem] content-end lg:col-start-2 lg:row-start-2 lg:mt-0 lg:min-h-52 lg:content-start">
          {!answered && (
            <div className="flex flex-col gap-3 lg:flex-col-reverse">
              <p className="text-balance text-center text-sm leading-snug text-muted-foreground lg:text-left">{de ? <>Zieh die Länder an ihren Platz. <span className="lg:hidden">Oder tippe eins an und nimm die Pfeile.</span><span className="hidden lg:inline">Oder wähle eins aus und bewege es mit den Pfeiltasten.</span></> : <>Drag the countries into place. <span className="lg:hidden">Or tap one and use the arrows.</span><span className="hidden lg:inline">Or select one and move it with the arrow keys.</span></>}</p>
              <Button size="lg" className="w-full" onClick={submit}><Check className="h-5 w-5" aria-hidden />{de ? "Reihenfolge prüfen" : "Check the order"}</Button>
            </div>
          )}
          {showDock && (
            <AnswerDock good={perfect} title={perfect ? undefined : de ? `${spots} von ${size} richtig` : `${spots} of ${size} right`} points={practice ? undefined : earned} streak={streak} last={last} onNext={next}>
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
                <Named country={pair.high} label={name(pair.high)} /><span>{words.more(times)}</span><Named country={pair.low} label={name(pair.low)} />
              </div>
            </AnswerDock>
          )}
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{spoken}</p>
    </div>
  );
}

function Named({ country, label }: { country: Country; label: string }) {
  return <span className="flex items-center gap-1.5 font-bold text-foreground"><BoxFlag code={country.flag} width={24} height={18} className="rounded-[3px]" />{label}</span>;
}

function EndLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-center text-[13px] font-semibold leading-tight text-primary lg:text-sm">{children}</p>;
}

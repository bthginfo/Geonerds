"use client";

import { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Check, Flame, Play, Share2, X } from "lucide-react";
import { QuizGame } from "@/games/quiz-core";
import { gameStyle } from "@/games/look";
import { CoverArt } from "@/components/home/game-art";
import { Shelf } from "@/components/home/shelf";
import { TodayBoard } from "@/components/home/today-board";
import { ReviewList, type ReviewItem } from "@/components/game/review";
import { Button } from "@/components/ui/button";
import { DAILY_PUZZLE_IDS, useDailyPuzzles } from "@/hooks/use-daily-puzzles";
import { useT } from "@/i18n/I18nProvider";
import { DAILY_COUNT, WEEKLY_COUNT, dateKey, msUntilNextWeek, msUntilTomorrow, streakFromDates, weekKey } from "@/lib/daily";
import { scoreStore } from "@/lib/leaderboard/local";
import { trackPlay } from "@/lib/play-stats-client";
import { sound } from "@/lib/sound";
import { cn, dateLocale, formatNumber } from "@/lib/utils";
import { useDaily } from "@/store/daily";
import { useDex } from "@/store/dex";
import { useWeekly } from "@/store/weekly";
import { generateDailyRounds, generateWeeklyRounds } from "./daily-rounds";

type Kind = "daily" | "weekly";
interface SeriesResult { score: number; correct: number; total: number; marks: boolean[] }

const GRADIENT: Record<Kind, string> = { daily: "from-orange-400 to-rose-500", weekly: "from-violet-500 to-fuchsia-600" };
const CARD = "rounded-[28px] bg-card ring-1 ring-inset ring-border/60";

/** The mixed quiz of the day or of the week: once per period, the same questions for everyone. */
export function SeriesPage({ kind }: { kind: Kind }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const daily = kind === "daily";
  const reducedMotion = useReducedMotion();
  const dailyResults = useDaily((state) => state.results), weeklyResults = useWeekly((state) => state.results);
  const results: Record<string, SeriesResult> = daily ? dailyResults : weeklyResults;
  // Set in the browser only, and left alone during a run: midnight must not swap the questions.
  const [period, setPeriod] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [review, setReview] = useState<{ period: string; items: ReviewItem[] } | null>(null);
  const puzzles = useDailyPuzzles();

  useEffect(() => {
    if (playing) return;
    const refresh = () => setPeriod(daily ? dateKey() : weekKey());
    refresh();
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [daily, playing]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    if (!playing) return;
    const root = document.documentElement;
    root.dataset.playing = "true";
    return () => { delete root.dataset.playing; };
  }, [playing]);

  const rounds = useMemo(() => (period ? (daily ? generateDailyRounds : generateWeeklyRounds)(period, locale) : []), [daily, period, locale]);
  const result = period ? results[period] : undefined;

  if (playing && period && !result) {
    return (
      <div className="game-scope play-ground flex flex-1 flex-col" style={gameStyle(kind)}>
        <QuizGame
          gameId={kind} rounds={rounds} mode="choice" difficulty={daily ? "medium" : "hard"} timed={false}
          onExit={() => setPlaying(false)}
          onFinish={(run) => {
            trackPlay(kind, "finish");
            const marks = run.marks ?? [];
            // Out of the full set, also after losing all lives: unplayed questions show as empty squares,
            // so two shared results stay comparable.
            const entry = { score: run.score, correct: run.correct, total: rounds.length, marks };
            if (daily) useDaily.getState().record({ date: period, ...entry });
            else useWeekly.getState().record({ week: period, ...entry });
            useDex.getState().record(kind, run.countryHits ?? []);
            scoreStore.saveRun({
              gameId: kind, difficulty: daily ? "medium" : "hard", mode: kind, score: run.score, correct: run.correct, total: run.total,
              bestStreak: run.bestStreak, durationMs: run.durationMs, createdAt: Date.now(),
            });
            setReview({ period, items: run.review ?? [] });
            setPlaying(false);
            sound.finish();
            if (run.correct === rounds.length && !reducedMotion) {
              import("canvas-confetti").then(({ default: confetti }) => { confetti({ particleCount: 90, spread: 80, startVelocity: 38, origin: { y: 0.3 } }); }).catch(() => undefined);
            }
          }}
        />
      </div>
    );
  }

  const title = t(`${kind}.title`);
  // Rebuilt from the questions of the period, so the answers can still be read tomorrow morning in another tab.
  const answers: ReviewItem[] = !result || !period ? [] : review?.period === period ? review.items
    : result.marks.map((good, index) => ({ round: rounds[index], good })).filter(({ round }) => round)
      .map(({ round, good }) => ({ key: round.key, good, answer: round.answerLabel, subject: round.subject, flag: round.answerFlag ?? round.factCountry?.flag }));

  return (
    <div className="geo-page flex-1">
      <div className="game-scope" style={gameStyle(kind)}>
        {result ? (
          <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
            <section aria-labelledby="series-title" className={cn(CARD, "overflow-hidden text-center")}>
              <CoverArt id={kind} gradient={GRADIENT[kind]} eager sizes="(min-width: 1024px) 560px, 94vw" className="h-28 sm:h-36" />
              <div className="p-5 sm:p-7">
                <h1 id="series-title" className="text-sm font-semibold text-muted-foreground">{title}</h1>
                <p className="mt-1 font-display text-3xl font-bold leading-tight">{de ? `${result.correct} von ${result.total} richtig` : `${result.correct} of ${result.total} right`}</p>
                <p className="mt-1 text-sm text-muted-foreground"><span className="font-display text-xl font-bold tabular-nums text-primary">{formatNumber(result.score, locale)}</span> {t("common.points")}</p>
                <Marks result={result} />
                <History kind={kind} results={results} period={period!} />
                <ShareButton kind={kind} period={period!} result={result} />
                <Countdown kind={kind} />
              </div>
            </section>
            <section aria-labelledby="series-answers" className={cn(CARD, "p-4 sm:p-6")}>
              <h2 id="series-answers" className="mb-2 font-display text-xl font-bold leading-tight">{de ? "Deine Antworten" : "Your answers"}</h2>
              <ReviewList items={answers} />
            </section>
          </div>
        ) : (
          <section aria-labelledby="series-title" className={cn(CARD, "grid overflow-hidden lg:grid-cols-[1.1fr_1fr]")}>
            <CoverArt id={kind} gradient={GRADIENT[kind]} eager sizes="(min-width: 1024px) 620px, 94vw" className="h-36 sm:h-56 lg:h-auto lg:min-h-[27rem]" />
            <div className="flex flex-col justify-center p-5 sm:p-8 lg:p-10">
              <h1 id="series-title" className="font-display text-[2rem] font-bold leading-none sm:text-5xl">{title}</h1>
              <p className="mt-3 max-w-md text-[17px] leading-relaxed text-muted-foreground">{t(`${kind}.subtitle`, { n: daily ? DAILY_COUNT : WEEKLY_COUNT })}</p>
              <Button size="lg" data-start disabled={!period} className="mt-6 w-full rounded-2xl text-lg sm:w-auto sm:self-start sm:px-8" onClick={() => { trackPlay(kind, "start"); setPlaying(true); }}>
                <Play className="h-5 w-5 fill-current" aria-hidden />{t(`${kind}.play`)}
              </Button>
              <p className="mt-3 text-sm text-muted-foreground">{de ? "Ein Versuch, drei Leben." : "One attempt, three lives."}</p>
              {period && <History kind={kind} results={results} period={period} />}
            </div>
          </section>
        )}
      </div>
      <Shelf id="more-today-title" title={de ? "Tagesrätsel" : "Daily puzzles"} action={de ? `${puzzles.solved} von ${DAILY_PUZZLE_IDS.length} gelöst` : `${puzzles.solved} of ${DAILY_PUZZLE_IDS.length} solved`} className="mt-12">
        <TodayBoard state={puzzles.state} next={puzzles.next} series={[daily ? "weekly" : "daily"]} />
      </Shelf>
    </div>
  );
}

/** One square per question. Ticks and crosses, so colour is not the only sign. */
function Marks({ result }: { result: SeriesResult }) {
  const { locale } = useT();
  const de = locale === "de";
  return (
    <ol className={cn("mx-auto mt-5 grid max-w-sm gap-1.5", result.total > 10 ? "grid-cols-10" : "grid-cols-8")}>
      {Array.from({ length: result.total }, (_, index) => {
        const mark = result.marks[index];
        return (
          <li key={index} aria-label={`${index + 1}: ${mark === undefined ? (de ? "nicht gespielt" : "not played") : mark ? (de ? "richtig" : "right") : de ? "falsch" : "wrong"}`} className={cn("grid aspect-square place-items-center rounded-[22%]", mark === undefined ? "bg-muted" : mark ? "bg-success text-white dark:text-emerald-950" : "bg-danger text-white dark:text-red-950")}>
            {mark !== undefined && (mark ? <Check className="h-4 w-4" strokeWidth={3.2} aria-hidden /> : <X className="h-4 w-4" strokeWidth={3.2} aria-hidden />)}
          </li>
        );
      })}
    </ol>
  );
}

/** The last seven days or five weeks, with the number of right answers. A gap is a gap in the streak. */
function History({ kind, results, period }: { kind: Kind; results: Record<string, SeriesResult>; period: string }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const daily = kind === "daily";
  const now = new Date();
  const slots = Array.from({ length: daily ? 7 : 5 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((daily ? 6 : 4) - index) * (daily ? 1 : 7));
    const key = daily ? dateKey(date) : weekKey(date);
    return {
      key, result: results[key], current: key === period,
      label: daily ? date.toLocaleDateString(dateLocale(locale), { weekday: "short" }).slice(0, 2) : `${de ? "KW" : "W"} ${Number(key.slice(-2))}`,
      name: daily ? date.toLocaleDateString(dateLocale(locale), { weekday: "long", day: "numeric", month: "long" }) : `${de ? "Kalenderwoche" : "Week"} ${Number(key.slice(-2))}`,
    };
  });
  const streak = daily ? streakFromDates(Object.keys(results)) : 0;
  if (!slots.some((slot) => slot.result)) return null;
  return (
    <div className="mt-5">
      <ul className="mx-auto flex max-w-sm justify-between gap-1 lg:mx-0 lg:max-w-md">
        {slots.map((slot) => (
          <li key={slot.key} className="flex min-w-0 flex-1 flex-col items-center gap-1.5" aria-label={`${slot.name}: ${slot.result ? `${slot.result.correct}/${slot.result.total}` : de ? "nicht gespielt" : "not played"}`}>
            <span aria-hidden className={cn("text-xs font-semibold", slot.current ? "text-foreground" : "text-muted-foreground")}>{slot.label}</span>
            <span aria-hidden className={cn("grid h-10 w-10 place-items-center rounded-full font-display text-base font-bold tabular-nums", slot.result ? "bg-primary text-primary-foreground" : slot.current ? "border-2 border-dashed border-primary" : "bg-muted text-muted-foreground")}>{slot.result?.correct ?? ""}</span>
          </li>
        ))}
      </ul>
      {streak > 1 && <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-orange-700 dark:text-orange-300"><Flame className="h-4 w-4" aria-hidden />{t("daily.streak", { n: streak })}</p>}
    </div>
  );
}

function ShareButton({ kind, period, result }: { kind: Kind; period: string; result: SeriesResult }) {
  const { t, locale } = useT();
  const [copied, setCopied] = useState(false);
  async function share() {
    const cells = Array.from({ length: result.total }, (_, index) => (result.marks[index] === undefined ? "⬜" : result.marks[index] ? "🟩" : "🟥"));
    const row = kind === "daily" ? 4 : 5;
    const grid = Array.from({ length: Math.ceil(cells.length / row) }, (_, index) => cells.slice(index * row, (index + 1) * row).join("")).join("\n");
    const text = `GeoNerds ${t(`${kind}.title`)} ${period}\n${grid}\n${result.correct}/${result.total}, ${formatNumber(result.score, locale)} ${t("common.points")}`;
    const url = `${window.location.origin}/${kind}`;
    try {
      if (navigator.share) await navigator.share({ title: "GeoNerds", text, url });
      else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch { /* The player closed the share sheet. */ }
  }
  return <Button size="lg" onClick={share} className="mt-6 w-full rounded-2xl">{copied ? <Check className="h-5 w-5" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}{copied ? t("result.copied") : t(`${kind}.share`)}</Button>;
}

function Countdown({ kind }: { kind: Kind }) {
  const { t, locale } = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(kind === "daily" ? msUntilTomorrow() : msUntilNextWeek());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [kind]);
  const seconds = Math.max(0, Math.floor((left ?? 0) / 1000)), two = (value: number) => String(value).padStart(2, "0");
  const days = Math.floor(seconds / 86400), hours = Math.floor(seconds / 3600) % 24, minutes = Math.floor(seconds / 60) % 60;
  const text = left === null ? "" : days > 0 ? (locale === "de" ? `${days} ${days === 1 ? "Tag" : "Tagen"} und ${hours} Std.` : `${days} ${days === 1 ? "day" : "days"} and ${hours} h`) : `${hours}:${two(minutes)}:${two(seconds % 60)}`;
  return <p className="mt-4 min-h-6 text-sm text-muted-foreground">{t(`${kind}.comeBack`)} <span className="font-semibold tabular-nums text-foreground">{text}</span></p>;
}

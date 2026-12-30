"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { BookOpen, Check, Crown, Home, Infinity as InfinityIcon, Play, RotateCcw, Share2, SlidersHorizontal, Sparkles, Star, Swords, Target, Trophy } from "lucide-react";
import type { RunResult } from "@/lib/types";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { Button } from "@/components/ui/button";
import { sound } from "@/lib/sound";
import { accuracy } from "@/lib/scoring";
import { BADGES, badgeName } from "@/lib/badges";
import { FlagImage } from "@/components/flag-image";
import { getCountryByCca3, countryName } from "@/data/countries";
import { SupportLink } from "@/components/support-cta";
import { cn, formatNumber, formatTime, tweenAt } from "@/lib/utils";
import { levelFromXp } from "@/lib/level";
import { ChallengeResultPanel, type ChallengeResultState } from "@/components/challenges/challenge-result";
import { PERMANENT_GAMES, getGame, type GameConfig } from "@/games/registry";
import { categoryOf } from "@/games/categories";
import { gameStyle } from "@/games/look";
import { GameArt } from "@/components/home/game-art";
import { msUntilNextDaily } from "@/games/puzzle-kit";
import { ReviewList, type ReviewItem } from "./review";
import { RunMap, marksOf } from "./run-map";

/** What a game with its own ending adds to the result. */
export interface ResultWrap {
  title?: string;
  detail?: string;
  /** Spoiler-free text, e.g. a grid of coloured squares. */
  share?: string;
  /** Today's puzzle: shows when the next one comes. */
  daily?: boolean;
  /** The way travelled, as [lat, lng] stops, for the map of the run. */
  path?: [number, number][];
}

const NO_COUNTRIES = { discovered: [] as string[], researched: [] as string[], unlocked: [] as string[], mastered: [] as string[] };

function useCountUp(target: number, still: boolean) {
  const [value, setValue] = useState(still ? target : 0);
  useEffect(() => {
    if (still) { setValue(target); return; }
    const start = performance.now(), span = Math.min(1100, 350 + target / 3);
    let frame = requestAnimationFrame(function step(now) {
      const p = tweenAt(now, start, span);
      setValue(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, still]);
  return value;
}

/** Three stars for ninety per cent, two for sixty, one for thirty. */
export const starsFor = (correct: number, total: number) => {
  const share = accuracy(correct, total);
  return share >= 90 ? 3 : share >= 60 ? 2 : share >= 30 ? 1 : 0;
};

export function ResultScreen({ result, isRecord, before = null, practice = false, review = [], wrap, newBadges = [], newCountries = NO_COUNTRIES, levelUp = null, onReplay, onMistakes, onSettings, challenge }: {
  result: RunResult;
  isRecord: boolean;
  /** Best score and total points before this run. */
  before?: { best: number; xp: number } | null;
  practice?: boolean;
  review?: ReviewItem[];
  wrap?: ResultWrap;
  newBadges?: string[];
  newCountries?: typeof NO_COUNTRIES;
  levelUp?: number | null;
  onReplay?: () => void;
  /** Practise only the questions answered wrong. */
  onMistakes?: (keys: string[]) => void;
  onSettings?: () => void;
  challenge?: ChallengeResultState;
}) {
  const { t, locale } = useT();
  const de = locale === "de";
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const soundPlayed = useRef(false);
  const celebrated = useRef(false);
  const shown = useCountUp(result.score, Boolean(reducedMotion));
  const game = getGame(result.gameId);
  const name = t(`games.${result.gameId}.name`);
  const collected = [...new Set([...newCountries.mastered, ...newCountries.unlocked, ...newCountries.researched, ...newCountries.discovered])];
  const mistakes = review.filter((item) => !item.good);
  const marks = useMemo(() => marksOf(review), [review]);
  const perfect = result.total > 2 && result.correct === result.total;
  // The very first run has nothing to beat yet.
  const beaten = isRecord && (before?.best ?? 0) > 0;
  // A decided duel already shows points, answers and time side by side.
  const decided = challenge?.status === "saved" && challenge.challenge.status === "resolved" && Boolean(challenge.challenge.attempts);
  const stars = review.length > 2 ? starsFor(result.correct, result.total) : null;

  useEffect(() => {
    if (!soundPlayed.current) { sound.finish(); soundPlayed.current = true; }
    if (!celebrated.current && !practice && !reducedMotion && result.score > 0 && (beaten || perfect || newBadges.length > 0 || levelUp)) {
      celebrated.current = true;
      import("canvas-confetti").then(({ default: confetti }) => {
        confetti({ particleCount: 90, spread: 80, startVelocity: 38, origin: { y: 0.3 } });
      }).catch(() => undefined);
    }
  }, [beaten, perfect, newBadges.length, levelUp, practice, reducedMotion, result.score]);

  async function share() {
    const marks = review.length > 1 && review.length <= 30 ? `${review.map((item) => (item.good ? "🟩" : "🟥")).join("").match(/.{1,20}/gu)!.join("\n")}\n` : "";
    const text = wrap?.share ?? `GeoNerds ${name}\n${marks}${result.correct}/${result.total}, ${formatNumber(result.score, locale)} ${t("common.points")}`;
    const url = /geo-nerds\.com/.test(text) ? undefined : `${window.location.origin}${localizedHref(`/play/${result.gameId}`, pathname)}`;
    try {
      if (navigator.share) await navigator.share({ title: "GeoNerds", text, url });
      else {
        await navigator.clipboard.writeText([text, url].filter(Boolean).join("\n"));
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch { /* The player closed the share sheet. */ }
  }

  const headline = practice ? (de ? "Übung beendet" : "Practice finished")
    : wrap?.title ? wrap.title
      : perfect ? (de ? "Fehlerfrei!" : "Flawless!")
      : beaten ? t("common.newRecord")
        : stars === null ? (de ? "Geschafft!" : "All done!")
          : stars === 3 ? (de ? "Meisterhaft!" : "Masterful!")
            : stars === 2 ? (de ? "Stark gespielt!" : "Well played!")
              : stars === 1 ? (de ? "Guter Anfang!" : "Good start!") : de ? "Dranbleiben!" : "Keep at it!";
  const xp = before ? levelFromXp(before.xp + result.score) : null;
  const xpFrom = before ? levelFromXp(before.xp) : null;
  const unlocked = BADGES.filter((badge) => newBadges.includes(badge.id));
  const toBest = before && !beaten && before.best > result.score ? before.best - result.score : 0;
  const link = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  return (
    <div className="game-scope play-ground flex-1" style={gameStyle(result.gameId)}>
      <div className={cn("mx-auto grid w-full max-w-lg items-start gap-4 px-4 pb-10 pt-[max(20px,env(safe-area-inset-top))] sm:pt-8", "lg:max-w-5xl lg:grid-cols-2 lg:gap-6")}>
        <section aria-labelledby="result-title" className="overflow-hidden rounded-[28px] bg-card text-center shadow-[0_20px_50px_-30px_oklch(0.2_0.03_255/.6)] ring-1 ring-inset ring-border/50 lg:sticky lg:top-6">
          {marks.length > 1 || wrap?.path ? <RunMap marks={marks} path={wrap?.path} className="h-37 sm:h-44" /> : game && <GameArt game={game} className="h-24 sm:h-28" />}
          <div className="px-5 pb-5 pt-4 sm:px-7">
            {challenge && !decided && <ChallengeResultPanel {...challenge} />}
            <p className={cn("text-sm font-semibold text-muted-foreground", decided && "mb-2")}>{name}</p>
            <h1 id="result-title" className={decided ? "sr-only" : "mt-0.5 font-display text-3xl font-bold leading-tight"}>{decided ? (de ? "Euer Duell" : "Your duel") : headline}</h1>
            {challenge && decided && <ChallengeResultPanel {...challenge} />}
            {stars !== null && !decided && (
              <p role="img" aria-label={de ? `${stars} von 3 Sternen` : `${stars} of 3 stars`} className="mt-2 flex items-end justify-center gap-1.5">
                {[0, 1, 2].map((index) => <Star key={index} aria-hidden className={cn(index === 1 ? "h-12 w-12" : "h-9 w-9", index < stars ? "tile-pop fill-amber-400 text-amber-500" : "fill-muted text-border")} style={{ animationDelay: `${200 + index * 180}ms` }} strokeWidth={1.6} />)}
              </p>
            )}
            {practice ? (
              <p className="mt-2 text-lg font-semibold">{t("result.summary", { correct: result.correct, total: result.total })}</p>
            ) : !decided && (
              <>
                <p className="mt-1 font-display text-[4.2rem] font-bold leading-none tabular-nums text-primary"><span aria-hidden>{formatNumber(shown, locale)}</span><span className="sr-only">{formatNumber(result.score, locale)}</span></p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {de ? "Punkte" : "Points"}
                  {beaten && <span className="font-semibold text-foreground">, {de ? `neuer Bestwert (bisher ${formatNumber(before!.best, locale)})` : `your new best (was ${formatNumber(before!.best, locale)})`}</span>}
                  {toBest > 0 && <span>, {de ? `noch ${formatNumber(toBest, locale)} bis zum Bestwert` : `${formatNumber(toBest, locale)} short of your best`}</span>}
                </p>
              </>
            )}

            {wrap?.detail && <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{wrap.detail}</p>}

            {!practice && xp && xpFrom && (
              <div className="mx-auto mt-4 max-w-xs">
                <div className="flex items-baseline justify-between text-xs font-semibold"><span className={cn(levelUp && "text-primary")}>{de ? "Stufe" : "Level"} {xp.level}{levelUp ? (de ? " erreicht!" : " reached!") : ""}</span><span className="tabular-nums text-muted-foreground">{formatNumber(xp.intoLevel, locale)} / {formatNumber(xp.levelSpan, locale)}</span></div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted"><div className="level-fill h-full rounded-full bg-primary" style={{ "--from": levelUp ? 0 : xpFrom.progress, "--to": xp.progress } as React.CSSProperties} /></div>
              </div>
            )}

            {!practice && !decided && (
              <dl className="mt-5 grid grid-cols-3 gap-2">
                <Stat label={de ? "Richtig" : "Correct"} value={`${result.correct}/${result.total}`} />
                <Stat label={de ? "Beste Serie" : "Best streak"} value={String(result.bestStreak)} />
                <Stat label={t("common.time")} value={formatTime(result.durationMs, locale)} />
              </dl>
            )}

            {!challenge && onReplay && (
              <div className="mt-5 grid gap-2">
                <Button size="lg" data-autofocus onClick={onReplay} className="rounded-2xl text-lg">{wrap?.daily && !practice ? <InfinityIcon className="h-5 w-5 shrink-0" aria-hidden /> : <RotateCcw className="h-5 w-5 shrink-0" aria-hidden />}{practice ? (de ? "Noch einmal üben" : "Practise again") : wrap?.daily ? (de ? "Endlos weiterspielen" : "Play an endless round") : de ? "Nochmal spielen" : "Play again"}</Button>
                {onMistakes && mistakes.length > 0 && <Button variant="secondary" size="lg" onClick={() => onMistakes(mistakes.map((item) => item.key))} className="rounded-2xl"><Target className="h-5 w-5 shrink-0" aria-hidden />{de ? `${mistakes.length} Fehler üben` : `Practise ${mistakes.length} ${mistakes.length === 1 ? "mistake" : "mistakes"}`}</Button>}
              </div>
            )}
            {challenge && <Link href="/challenges" className="mt-5 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-base font-semibold text-primary-foreground"><Swords className="h-5 w-5" aria-hidden />{de ? "Zu deinen Duellen" : "Go to your duels"}</Link>}

            <nav aria-label={de ? "Weiter" : "Continue"} className="mt-3 flex gap-1">
              {onSettings && <button type="button" onClick={onSettings} className={link}>{practice ? <Play className="h-5 w-5" aria-hidden /> : <SlidersHorizontal className="h-5 w-5" aria-hidden />}{practice ? (de ? "Um Punkte" : "For points") : de ? "Optionen" : "Options"}</button>}
              {!practice && <button type="button" onClick={share} className={link}>{copied ? <Check className="h-5 w-5" aria-hidden /> : <Share2 className="h-5 w-5" aria-hidden />}{copied ? t("result.copied") : t("result.share")}</button>}
              {!challenge && !practice && <Link href={`/leaderboard?game=${result.gameId}`} className={link}><Trophy className="h-5 w-5" aria-hidden />{de ? "Rangliste" : "Rankings"}</Link>}
              <Link href={localizedHref("/", pathname)} className={link}><Home className="h-5 w-5" aria-hidden />{t("nav.home")}</Link>
            </nav>
          </div>
        </section>

        <div className="grid min-w-0 gap-4">
          {wrap?.share && !practice && (
            <Panel title={de ? "Zum Teilen" : "To share"}>
              <pre className="whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl bg-muted/70 px-4 py-3 font-sans text-[15px] leading-snug">{wrap.share}</pre>
              <Button variant="secondary" className="mt-3 w-full" onClick={share}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}{copied ? t("result.copied") : de ? "Ergebnis teilen" : "Share result"}</Button>
              {wrap.daily && <NextDaily />}
            </Panel>
          )}
          {unlocked.length > 0 && (
            <Panel title={unlocked.length === 1 ? t("badges.unlocked") : t("badges.unlockedN", { n: unlocked.length })}>
              <ul className="flex flex-wrap gap-2">
                {unlocked.map((badge) => { const Icon = badge.icon; return <li key={badge.id} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-amber-400/20 px-3 text-sm font-semibold"><Icon className="h-4 w-4 text-amber-700 dark:text-amber-300" aria-hidden />{badgeName(badge, locale)}</li>; })}
              </ul>
            </Panel>
          )}
          {collected.length > 0 && (
            <Panel
              title={newCountries.mastered.length > 0 ? (de ? `${newCountries.mastered.length} Länder gemeistert` : `${newCountries.mastered.length} countries mastered`)
                : newCountries.unlocked.length > 0 ? t("result.countriesUnlocked", { n: newCountries.unlocked.length })
                  : newCountries.researched.length > 0 ? (de ? `${newCountries.researched.length} Länder erforscht` : `${newCountries.researched.length} countries researched`)
                    : de ? `${collected.length} neu in deiner Sammlung` : `${collected.length} new in your collection`}
              icon={<Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />}
            >
              <ul className="flex flex-wrap gap-1.5">
                {collected.slice(0, 18).map((cca3) => {
                  const country = getCountryByCca3(cca3);
                  if (!country) return null;
                  return (
                    <li key={cca3} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-muted px-2.5 text-[13px] font-medium">
                      <FlagImage code={country.flag} className="w-5" rounded={false} />{countryName(country, locale)}
                      {newCountries.mastered.includes(cca3) ? <Crown className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden /> : newCountries.unlocked.includes(cca3) && <Check className="h-3.5 w-3.5 text-success" aria-hidden />}
                    </li>
                  );
                })}
              </ul>
              <Link href="/collection" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"><BookOpen className="h-4 w-4" aria-hidden />{t("collection.title")}</Link>
            </Panel>
          )}
          {review.length > 0 && <Panel title={de ? "Deine Antworten" : "Your answers"}><ReviewList items={review} /></Panel>}
          {!challenge && <UpNext gameId={result.gameId} seed={result.createdAt} />}
          <div className="text-center"><SupportLink /></div>
        </div>
      </div>
    </div>
  );
}

/** Counts down to the next daily puzzle, which appears at midnight UTC. */
function NextDaily() {
  const { locale } = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(msUntilNextDaily());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  if (left === null) return null;
  const seconds = Math.floor(left / 1000), two = (value: number) => String(value).padStart(2, "0");
  return <p className="mt-3 text-center text-sm text-muted-foreground">{locale === "de" ? "Das nächste Tagesrätsel kommt in" : "The next daily puzzle arrives in"} <span className="font-semibold tabular-nums text-foreground">{two(Math.floor(seconds / 3600))}:{two(Math.floor((seconds % 3600) / 60))}:{two(seconds % 60)}</span></p>;
}

function Panel({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/50 sm:p-5">
      <h2 className="mb-2.5 flex items-center gap-2 font-display text-lg font-bold leading-tight">{icon}{title}</h2>
      {children}
    </section>
  );
}

/** Related games: two from the same theme, one from elsewhere, so players discover more. */
function UpNext({ gameId, seed }: { gameId: string; seed: number }) {
  const { t, locale } = useT();
  const pathname = usePathname();
  const own = categoryOf(gameId);
  const turn = Math.abs(Math.floor(seed / 1000));
  const same = (own?.games ?? []).filter((id) => id !== gameId && getGame(id));
  const other = PERMANENT_GAMES.map((game) => game.id).filter((id) => id !== gameId && !own?.games.includes(id));
  const ids = [...new Set([same[turn % Math.max(1, same.length)], same[(turn + 1) % Math.max(1, same.length)], other[(turn * 7) % Math.max(1, other.length)]])];
  const games = ids.map((id) => (id ? getGame(id) : undefined)).filter((game): game is GameConfig => Boolean(game));
  if (!games.length) return null;
  return (
    <section aria-labelledby="up-next-title">
      <h2 id="up-next-title" className="mb-2.5 px-1 font-display text-lg font-bold">{locale === "de" ? "Als Nächstes" : "Up next"}</h2>
      <ul className="grid grid-cols-3 gap-2.5">
        {games.map((game) => (
          <li key={game.id} className="min-w-0">
            <Link href={localizedHref(`/play/${game.id}`, pathname)} className="geo-tile block h-full overflow-hidden rounded-2xl bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <GameArt game={game} className="aspect-[16/10]" />
              <span className="block hyphens-auto px-2.5 pb-2.5 pt-2 font-display text-[15px] font-bold leading-tight">{t(`games.${game.id}.name`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end rounded-2xl bg-muted/60 px-1.5 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

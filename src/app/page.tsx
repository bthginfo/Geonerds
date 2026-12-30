"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { GAMES, getGame, type GameConfig } from "@/games/registry";
import { SEASON_CATEGORIES } from "@/games/categories";
import { isFeaturedGame, nextFeatureTransition } from "@/games/featured";
import { useSeason } from "@/hooks/use-season";
import { DAILY_PUZZLE_IDS, useDailyPuzzles } from "@/hooks/use-daily-puzzles";
import { useAllRuns } from "@/hooks/use-scores";
import { apiPopularGames } from "@/lib/play-stats-client";
import { FALLBACK_POPULAR } from "@/lib/play-stats";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { cn } from "@/lib/utils";
import { useProgression } from "@/store/progression";
import { SupportCard } from "@/components/support-cta";
import { FeedbackCallout } from "@/components/community/feedback-callout";
import { CommunityNotification } from "@/components/community/community-notification";
import { HomeHero } from "@/components/home/home-hero";
import { TodayBoard, useNextPuzzles } from "@/components/home/today-board";
import { GameLibrary } from "@/components/home/game-library";
import { ProgressBand } from "@/components/home/progress-band";
import { HomeFaq } from "@/components/home/home-faq";
import { GameFeature, GameRow, GameTile, type GameTileMeta } from "@/components/home/game-tile";
import { Shelf, Swipe } from "@/components/home/shelf";
import { seasonGreeting } from "@/components/season/greeting";

const NewYearTicker = dynamic(() => import("@/components/season/new-year-ticker").then((m) => m.NewYearTicker), { ssr: false });
const EasterCustom = dynamic(() => import("@/components/season/easter-custom").then((m) => m.EasterCustom), { ssr: false, loading: () => <div aria-hidden className="min-h-80 rounded-3xl bg-card" /> });
/** For a first visit: known to everybody, quick, and different from each other. */
const STARTERS = ["flags", "map-click", "capitals", "outline"];

function useCatalogNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = nextFeatureTransition(GAMES, current);
      if (next !== null) timer = setTimeout(refresh, Math.min(next - current, 2_147_483_647));
    };
    const onVisible = () => { if (!document.hidden) refresh(); };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  return now;
}

const configs = (ids: readonly string[]) => ids.map((id) => getGame(id)).filter((game): game is GameConfig => Boolean(game));

export default function Home() {
  const { t, locale } = useT();
  const de = locale === "de";
  const router = useRouter();
  const pathname = usePathname();
  const { runs } = useAllRuns();
  const progression = useProgression();
  const now = useCatalogNow();
  const season = useSeason();
  const puzzles = useDailyPuzzles();
  const nextPuzzles = useNextPuzzles();
  const [popular, setPopular] = useState<string[]>([...FALLBACK_POPULAR]);

  useEffect(() => {
    const controller = new AbortController();
    void apiPopularGames(controller.signal).then((games) => {
      const ids = games.map((game) => game.gameId).filter((id) => getGame(id));
      // Too few live counts: keep the editorial shelf rather than a sparse list.
      if (ids.length >= 4) setPopular([...ids, ...FALLBACK_POPULAR.filter((id) => !ids.includes(id))]);
    });
    return () => controller.abort();
  }, []);

  const bestByGame = useMemo(() => {
    const best: Record<string, number> = {};
    for (const run of runs ?? []) best[run.gameId] = Math.max(best[run.gameId] ?? 0, run.score);
    return best;
  }, [runs]);
  const metaFor = (game: GameConfig): GameTileMeta => ({
    best: bestByGame[game.id],
    isNew: isFeaturedGame(game, now),
    solvedToday: puzzles.state[game.id]?.solved,
    streak: puzzles.state[game.id]?.streak || undefined,
  });

  const lately = useMemo(() => [...new Set([...(runs ?? [])].sort((a, b) => b.createdAt - a.createdAt).map((run) => run.gameId as string))]
    .filter((id) => { const game = getGame(id); return game && (!game.season || game.season === season); }).slice(0, 4), [runs, season]);
  // A single recent game would look lost: the starters fill the row.
  const resume = [...lately, ...STARTERS.filter((id) => !lately.includes(id))].slice(0, 4);
  const newest = GAMES.filter((game) => !game.season && isFeaturedGame(game, now)).sort((a, b) => Date.parse(b.featuredSince!) - Date.parse(a.featuredSince!));
  const themed = season ? SEASON_CATEGORIES[season] : null;
  const chart = configs(popular).filter((game) => !game.season || game.season === season).slice(0, 6);
  const points = progression.totalScore || runs?.reduce((sum, run) => sum + run.score, 0) || 0;

  function surpriseMe() {
    const pool = GAMES.filter((game) => (!game.season || game.season === season) && !DAILY_PUZZLE_IDS.includes(game.id));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) router.push(localizedHref(`/play/${pick.id}`, pathname));
  }

  // Two seasonal games stand next to the newest ones, a single one gets the full width.
  const single = themed?.games.length === 1;
  const tile = "w-[44%] shrink-0 snap-start sm:w-auto";

  return (
    <div className="geo-page flex-1">
      <HomeHero greeting={seasonGreeting(season, new Date(now ?? 0), locale)} puzzle={puzzles.next} allSolved={puzzles.solved === DAILY_PUZZLE_IDS.length} points={points} onSurprise={surpriseMe} />
      <CommunityNotification />
      <div className="space-y-12 lg:space-y-14">
        <Shelf id="resume-title" title={lately.length ? (de ? "Weiterspielen" : "Keep playing") : (de ? "Guter Einstieg" : "A good place to start")}>
          <Swipe className="sm:grid-cols-4 lg:gap-5">
            {configs(resume).map((game) => <GameTile key={game.id} game={game} meta={{ ...metaFor(game), isNew: false }} className={tile} eager />)}
          </Swipe>
        </Shelf>

        <Shelf id="today-title" title={de ? "Heute" : "Today"} action={<>{de ? `${puzzles.solved} von ${DAILY_PUZZLE_IDS.length} gelöst` : `${puzzles.solved} of ${DAILY_PUZZLE_IDS.length} solved`}{nextPuzzles && <span className="ml-3 hidden sm:inline">{nextPuzzles}</span>}</>}>
          <TodayBoard state={puzzles.state} next={puzzles.next} />
        </Shelf>

        {(themed || newest.length > 0) && (
          <div className={cn("grid gap-x-5 gap-y-12", themed && !single && newest.length > 0 && "lg:grid-cols-2")}>
            {themed && (
              <Shelf id="season-title" title={themed.name[locale]} action={themed.until[locale]}>
                {season === "newyear" && <NewYearTicker />}
                {single ? (
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] lg:gap-5">
                    {configs(themed.games).map((game) => <GameFeature key={game.id} game={game} meta={metaFor(game)} sizes="(min-width: 1024px) 700px, 94vw" cta={de ? "Jetzt spielen" : "Play now"} className="aspect-[16/11] sm:aspect-auto sm:min-h-80 lg:min-h-100 [&_img]:object-top" />)}
                    {season === "easter" && <EasterCustom />}
                  </div>
                ) : <div className="grid grid-cols-2 gap-3 lg:gap-5">{configs(themed.games).map((game) => <GameTile key={game.id} game={game} meta={metaFor(game)} />)}</div>}
              </Shelf>
            )}
            {newest.length > 0 && (
              <Shelf id="fresh-title" title={de ? "Ganz neu" : "Brand new"} action={<a href="#new-games" className="font-semibold text-primary hover:underline">{de ? "Alle neuen Spiele" : "All new games"}</a>}>
                <div className={cn("grid grid-cols-2 gap-3 lg:gap-5", (!themed || single) && "lg:grid-cols-4")}>{newest.slice(0, themed && !single ? 2 : 4).map((game) => <GameTile key={game.id} game={game} meta={{ ...metaFor(game), isNew: false }} />)}</div>
              </Shelf>
            )}
          </div>
        )}

        <Shelf id="popular-title" title={de ? "Beliebt diese Woche" : "Popular this week"}>
          {/* The key resets the swipe position when live counts replace the first list. */}
          <ol key={chart.map((game) => game.id).join()} className="geo-shelf -mx-4 grid snap-x snap-mandatory auto-cols-[84%] grid-flow-col grid-rows-3 gap-x-4 overflow-x-auto px-4 sm:mx-0 sm:snap-none sm:auto-cols-fr sm:grid-flow-row sm:grid-cols-2 sm:grid-rows-none sm:gap-x-6 sm:gap-y-1 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {chart.map((game, index) => (
              <li key={game.id} className="flex min-w-0 snap-start items-center gap-2">
                <span className="w-7 shrink-0 text-center font-display text-3xl font-bold tabular-nums text-muted-foreground/70" aria-hidden>{index + 1}</span>
                <GameRow game={game} meta={metaFor(game)} className="flex-1" />
              </li>
            ))}
          </ol>
        </Shelf>

        <ProgressBand />

        <GameLibrary now={now} season={season} metaFor={metaFor} />

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-14">
          <HomeFaq />
          <aside aria-label={t("support.title")} className="min-w-0">
            <FeedbackCallout />
            <SupportCard />
          </aside>
        </div>
      </div>
    </div>
  );
}

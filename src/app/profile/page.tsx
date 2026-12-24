"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Settings2, Swords } from "lucide-react";
import { KnownWorld } from "@/components/collection/known-world";
import { CommunityAwards } from "@/components/community/community-award";
import { PageHead } from "@/components/layout/page-head";
import { GameList } from "@/components/profile/game-list";
import { Medal, TIER_ORDER } from "@/components/profile/medal";
import { PlayerCard } from "@/components/profile/player-card";
import { getGame } from "@/games/registry";
import { useCommunityRewards } from "@/hooks/use-community-rewards";
import { useAllRuns } from "@/hooks/use-scores";
import { useT } from "@/i18n/I18nProvider";
import { badgeName, badgeProgress, badgeTier, computeStats, visibleBadges } from "@/lib/badges";
import { streakFromDates } from "@/lib/daily";
import { DEX_POOL } from "@/lib/dex";
import { formatNumber } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useDaily } from "@/store/daily";
import { useDex } from "@/store/dex";
import { useProgression } from "@/store/progression";

const TILE = "group flex min-w-0 flex-col rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60 transition-colors hover:ring-primary/50 sm:p-5";

export default function ProfilePage() {
  const { t, locale } = useT();
  const de = locale === "de";
  const { runs } = useAllRuns();
  const user = useAuth((store) => store.user);
  const dailyResults = useDaily((store) => store.results);
  const progression = useProgression();
  const community = useCommunityRewards();
  const dexHits = useDex((store) => store.hits);

  const stats = useMemo(() => computeStats(runs ?? [], dexHits, progression, community.badgeIds), [runs, dexHits, progression, community.badgeIds]);
  const badges = useMemo(() => visibleBadges(stats), [stats]);
  const earned = useMemo(() => badges.filter((badge) => badge.earned(stats)).sort((a, b) => TIER_ORDER[badgeTier(b)] - TIER_ORDER[badgeTier(a)]), [badges, stats]);
  const next = useMemo(() => badges.map((badge) => ({ badge, progress: badgeProgress(badge, stats) }))
    .filter((item) => !item.badge.earned(stats) && item.progress && item.progress.target > 1)
    .sort((a, b) => b.progress!.current / b.progress!.target - a.progress!.current / a.progress!.target)[0], [badges, stats]);
  const streak = useMemo(() => streakFromDates(Object.keys(dailyResults)), [dailyResults]);
  const { accuracy, games } = useMemo(() => {
    let correct = 0, total = 0;
    const best = new Map<string, number>();
    for (const run of runs ?? []) {
      correct += run.correct ?? 0;
      total += run.total ?? 0;
      best.set(run.gameId, Math.max(best.get(run.gameId) ?? 0, run.score));
    }
    return {
      accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
      games: [...best].filter(([id]) => getGame(id)).map(([id, score]) => ({ id, best: score, runs: stats.runsByGame[id] ?? 1 })).sort((a, b) => b.runs - a.runs).slice(0, 6),
    };
  }, [runs, stats]);

  return (
    <div className="geo-page flex-1 !max-w-5xl">
      <PageHead title={t("nav.profile")} action={<Link href="/settings" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-4 text-sm font-semibold ring-1 ring-inset ring-border/60 hover:bg-muted"><Settings2 className="h-4 w-4" aria-hidden />{t("settings.title")}</Link>} />

      <div className="mt-5">
        <PlayerCard
          name={user?.name ?? t("profile.guest")} xp={stats.totalScore}
          stats={[
            { label: de ? "Runden" : "Runs", value: formatNumber(stats.totalRuns, locale) },
            { label: de ? "Punkte" : "Points", value: formatNumber(stats.totalScore, locale) },
            { label: de ? "richtig" : "correct", value: `${accuracy}${de ? " " : ""}%` },
            { label: de ? "beste Serie" : "best streak", value: String(stats.bestStreak) },
            { label: de ? (streak === 1 ? "Tag in Folge" : "Tage in Folge") : (streak === 1 ? "day in a row" : "days in a row"), value: String(streak) },
          ]}
        />
      </div>

      {!user && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-primary/10 p-4 sm:px-5">
          <p className="min-w-0 flex-1 basis-60 text-[15px] font-medium leading-relaxed">{de ? "Dieser Stand liegt nur auf diesem Gerät. Mit einem kostenlosen Konto kommen deine Runden in die Bestenliste." : "This progress lives on this device only. With a free account your runs join the leaderboard."}</p>
          <Link href="/settings#account" className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">{t("account.signIn")}</Link>
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Link href="/collection" className={TILE}>
          <span className="map-sea block overflow-hidden rounded-2xl"><KnownWorld className="block w-full" /></span>
          <h2 className="mt-4 font-display text-xl font-bold leading-tight">{de ? "Deine Welt" : "Your world"}</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">{stats.dexDiscovered === 0 ? (de ? "Noch ist die Karte leer. Jedes richtige Land bekommt Farbe." : "The map is still empty. Every right country takes on colour.") : de ? `${stats.dexDiscovered} von ${DEX_POOL.length} Ländern entdeckt, ${stats.dexUnlocked} davon komplett` : `${stats.dexDiscovered} of ${DEX_POOL.length} countries discovered, ${stats.dexUnlocked} of them complete`}</p>
        </Link>
        <Link href="/badges" className={TILE}>
          {earned.length > 0 && <span className="grid grid-cols-4 justify-items-center gap-y-3 pb-1 sm:grid-cols-5 md:grid-cols-4">{earned.slice(0, 8).map((badge) => <Medal key={badge.id} badge={badge} className="h-14 w-14 sm:h-16 sm:w-16" />)}</span>}
          {next && (
            <span className={`flex items-center gap-3 rounded-2xl bg-muted p-3 ${earned.length > 0 ? "mt-auto" : ""}`}>
              <Medal badge={next.badge} earned={false} progress={next.progress!.current / next.progress!.target} className="h-12 w-12" />
              <span className="min-w-0 text-sm"><span className="block text-muted-foreground">{de ? "Dein nächstes Ziel" : "Your next goal"}</span><span className="block truncate font-semibold">{badgeName(next.badge, locale)}, {formatNumber(next.progress!.current, locale)} {de ? "von" : "of"} {formatNumber(next.progress!.target, locale)}</span></span>
            </span>
          )}
          <h2 className="mt-4 font-display text-xl font-bold leading-tight">{t("badges.title")}</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">{de ? `${earned.length} von ${badges.length} verdient` : `${earned.length} of ${badges.length} earned`}</p>
        </Link>
      </div>

      <CommunityAwards badgeIds={community.badgeIds} />

      {games.length > 0 && (
        <section className="mt-9" aria-labelledby="games-title">
          <h2 id="games-title" className="geo-section-title">{de ? "Deine meistgespielten Spiele" : "Your most played games"}</h2>
          <div className="mt-3"><GameList games={games} /></div>
        </section>
      )}

      <div className="mt-9 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-card p-5 ring-1 ring-inset ring-border/60">
        <p className="min-w-0 flex-1 basis-60"><span className="block font-display text-xl font-bold leading-tight">{de ? "Miss dich mit anderen" : "Compete with others"}</span><span className="mt-1 block text-[15px] text-muted-foreground">{de ? "Gegen Freunde, GeoNerds aus aller Welt oder GeoBot." : "Against friends, GeoNerds from around the world or GeoBot."}</span></p>
        <Link href="/challenges" className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground"><Swords className="h-4 w-4" aria-hidden />{de ? "Zu den Duellen" : "Go to duels"}</Link>
      </div>
    </div>
  );
}

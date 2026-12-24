"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronLeft, Swords } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { apiUserProfile, type PublicProfile } from "@/lib/online";
import { formatNumber } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { GameList } from "@/components/profile/game-list";
import { PlayerCard } from "@/components/profile/player-card";
import { PublicProfileBadges } from "@/components/profile/public-profile-badges";

export default function PublicProfilePage() {
  const params = useParams<{ name: string }>();
  // Next already decodes this route segment; keying content removes prior-user state immediately.
  return <PublicProfileContent key={`public-profile:${params.name}`} name={params.name} />;
}

function PublicProfileContent({ name }: { name: string }) {
  const { t, locale } = useT();
  const viewerName = useAuth((state) => state.user?.name);
  const [reload, setReload] = useState(0);

  const [state, setState] = useState<{ loading: boolean; profile: PublicProfile | null; found: boolean; error?: string }>({
    loading: true,
    profile: null,
    found: false,
  });

  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, profile: null, found: false });
    void apiUserProfile(name, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      if (res.error || !res.configured) {
        setState({ loading: false, profile: null, found: false, error: res.error ?? "not_configured" });
      } else {
        setState({ loading: false, profile: res.profile ?? null, found: res.found });
      }
    }).catch(() => {
      if (!controller.signal.aborted) setState({ loading: false, profile: null, found: false, error: "service_unavailable" });
    });
    return () => controller.abort();
  }, [name, reload]);

  const de = locale === "de";
  const profile = state.profile;
  const own = profile?.name.toLocaleLowerCase() === viewerName?.toLocaleLowerCase();

  return (
    <div className="geo-page flex-1 !max-w-4xl">
      <Link href="/leaderboard" className="-ml-1.5 mb-3 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" aria-hidden />{t("leaderboard.title")}</Link>
      {state.loading ? (
        <div role="status" aria-busy="true">
          <span className="sr-only">{t("common.loading")}</span>
          <div className="player-card h-64 rounded-[28px] opacity-60" aria-hidden />
          <div className="mt-8 grid gap-4 sm:grid-cols-2" aria-hidden>{[0, 1, 2, 3].map((item) => <div key={item} className="h-14 rounded-2xl bg-muted" />)}</div>
        </div>
      ) : state.error ? (
        <div className="rounded-3xl bg-card px-5 py-10 text-center ring-1 ring-inset ring-border/60">
          <h1 className="font-display text-2xl font-bold">{de ? "Profil gerade nicht erreichbar" : "Profile out of reach right now"}</h1>
          <p role="alert" className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">{state.error === "not_configured" ? (de ? "Der Online-Dienst ist gerade nicht verbunden. Versuche es später noch einmal." : "The online service is not connected right now. Try again later.") : (de ? "Prüfe deine Verbindung und versuche es noch einmal." : "Check your connection and try again.")}</p>
          <Button type="button" variant="secondary" onClick={() => setReload((value) => value + 1)} className="mt-5">{de ? "Erneut laden" : "Try again"}</Button>
        </div>
      ) : !state.found || !profile ? (
        <div className="rounded-3xl bg-card px-5 py-10 text-center ring-1 ring-inset ring-border/60"><h1 className="break-words font-display text-2xl font-bold">{t("profile.notFound", { name })}</h1></div>
      ) : (
        <>
          <PlayerCard
            as="h1" name={profile.name} xp={profile.totalScore}
            stats={[
              { label: de ? "Punkte" : "Points", value: formatNumber(profile.totalScore, locale) },
              { label: de ? "Runden" : "Runs", value: formatNumber(profile.totalRuns, locale) },
              { label: de ? "beste Serie" : "best streak", value: String(profile.bestStreak) },
            ]}
          />
          {!own && <Link href={`/challenges?opponent=${encodeURIComponent(profile.name)}`} className="mt-4 inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-2 font-semibold text-primary-foreground"><Swords className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-words [overflow-wrap:anywhere]">{de ? `${profile.name} herausfordern` : `Challenge ${profile.name}`}</span></Link>}
          <PublicProfileBadges key={`public-profile-badges:${profile.name}`} profileName={profile.name} badgeIds={profile.badgeIds ?? []} locale={locale} />
          <section className="mt-9" aria-labelledby="best-title">
            <h2 id="best-title" className="geo-section-title">{t("profile.bestPerGame")}</h2>
            {profile.games.length ? <div className="mt-3"><GameList games={profile.games.map((game) => ({ id: game.game_id, best: game.best, runs: game.runs }))} /></div>
              : <p className="mt-3 text-[15px] text-muted-foreground">{de ? "Dieses Konto hat noch keine Ergebnisse." : "This account has no results yet."}</p>}
          </section>
        </>
      )}
    </div>
  );
}

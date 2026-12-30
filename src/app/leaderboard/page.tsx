"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, Loader2 } from "lucide-react";
import { DuelBoard } from "@/components/community/duel-board";
import { PageHead } from "@/components/layout/page-head";
import { BoardNote, BoardSkeleton, Pager, Ranking } from "@/components/leaderboard/ranking";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { GAMES } from "@/games/registry";
import { useAllRuns } from "@/hooks/use-scores";
import { useT } from "@/i18n/I18nProvider";
import { CHALLENGE_GAME_IDS, type GeoChallengeGameId } from "@/lib/challenges";
import { scoreStore } from "@/lib/leaderboard/local";
import { apiTopScores, type OnlineScore } from "@/lib/online";
import type { GameId } from "@/lib/types";
import { formatNumber, formatTime } from "@/lib/utils";
import { useAuth } from "@/store/auth";

type Scope = "global" | "device" | "duels";
type Period = "month" | "all";
const PAGE = 100;

export default function LeaderboardPage() {
  const { t } = useT();
  return <Suspense fallback={<div className="geo-page py-8 text-sm text-muted-foreground">{t("common.loading")}</div>}><LeaderboardContent /></Suspense>;
}

function LeaderboardContent() {
  const { t, locale } = useT();
  const de = locale === "de";
  const params = useSearchParams();
  const { runs, refresh } = useAllRuns();
  const user = useAuth((state) => state.user);
  // A link from a result or a game opens the board of that game.
  const [query, setQuery] = useState<{ scope: Scope; period: Period; filter: GameId | "all"; page: number }>(() => {
    const scope = params.get("scope"), wanted = params.get("game");
    return {
      scope: scope === "duels" || scope === "device" ? scope : "global", period: "month", page: 0,
      filter: GAMES.some((game) => game.id === wanted) ? wanted as GameId : "all",
    };
  });
  const { scope, period, filter, page } = query;
  const change = (next: Partial<typeof query>) => setQuery((current) => ({ ...current, page: 0, ...next }));

  const [online, setOnline] = useState<{ key: string; configured: boolean; scores: OnlineScore[] } | null>(null);
  const [retry, setRetry] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(false);
  const key = `${filter}:${period}:${page}:${retry}`;

  useEffect(() => {
    if (scope !== "global") return;
    let active = true;
    apiTopScores(filter, period, page)
      .then((result) => { if (active) setOnline({ key, configured: result.configured, scores: result.scores ?? [] }); })
      .catch(() => { if (active) setOnline({ key, configured: false, scores: [] }); });
    return () => { active = false; };
  }, [scope, filter, period, page, key]);

  const mine = useMemo(() => (runs ?? []).filter((run) => filter === "all" || run.gameId === filter).sort((a, b) => b.score - a.score || a.durationMs - b.durationMs).slice(0, 50), [runs, filter]);
  const games = GAMES.filter((game) => scope !== "duels" || CHALLENGE_GAME_IDS.some((id) => id === game.id));
  const board = online?.key === key ? online : null;

  async function clear() {
    if (clearing) return;
    setClearing(true);
    setClearError(false);
    try { await scoreStore.clear(); refresh(); setConfirmClear(false); }
    catch { setClearError(true); }
    finally { setClearing(false); }
  }

  const describe = (game: string | null, difficulty: string | null, ms: number | null) => {
    const name = game ? t(`games.${game}.name`) : "";
    const rest = [difficulty && t(`difficulty.${difficulty}`), ms !== null && formatTime(ms, locale)].filter(Boolean).join(", ");
    // Some names end with a question mark, which does not take a comma.
    return name ? `${name}${name.endsWith("?") ? " " : ", "}${rest}` : rest;
  };

  return (
    <div className="geo-page flex-1 !max-w-3xl">
      <PageHead title={t("leaderboard.title")} />
      <div className="mt-5 grid gap-3">
        <div className="geo-segmented !grid grid-cols-3" role="group" aria-label={de ? "Bestenliste auswählen" : "Choose a leaderboard"}>
          {([["global", de ? "Weltweit" : "Worldwide"], ["duels", de ? "Duelle" : "Duels"], ["device", de ? "Nur ich" : "Just me"]] as const).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={scope === id} onClick={() => change({ scope: id, filter: id === "duels" && !CHALLENGE_GAME_IDS.some((game) => game === filter) ? "all" : filter })} className="geo-segment min-w-0 !px-2">{name}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-40">
            <select value={filter} onChange={(event) => change({ filter: event.target.value as GameId | "all" })} aria-label={de ? "Spiel" : "Game"} className="geo-control w-full appearance-none truncate !pr-10 font-semibold">
              <option value="all">{t("leaderboard.all")}</option>
              {games.map((game) => <option key={game.id} value={game.id}>{t(`games.${game.id}.name`)}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          </div>
          {scope !== "device" && (
            <div className="geo-segmented flex-none" role="group" aria-label={de ? "Zeitraum" : "Period"}>
              {([["month", de ? "Monat" : "Month"], ["all", de ? "Gesamt" : "All time"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={period === id} onClick={() => change({ period: id })} className="geo-segment">{name}</button>)}
            </div>
          )}
        </div>
      </div>

      <div className="mt-7">
        {scope === "duels" ? <DuelBoard game={filter as GeoChallengeGameId | "all"} period={period} page={page} onPage={(next) => change({ page: next })} />
          : scope === "device" ? (
            mine.length === 0 ? (
              <BoardNote title={de ? "Noch keine Runde gespielt" : "No runs yet"}><p>{de ? "Deine besten Runden sammeln sich hier, auch ohne Konto." : "Your best runs collect here, even without an account."}</p><Link href="/" className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 font-semibold text-primary-foreground">{de ? "Spiel aussuchen" : "Choose a game"}</Link></BoardNote>
            ) : (
              <>
                <Ranking
                  key={filter} podium={false} label={de ? "Deine besten Runden" : "Your best runs"}
                  entries={mine.map((run, index) => ({
                    key: run.id, rank: index + 1, name: t(`games.${run.gameId}.name`), game: run.gameId, value: formatNumber(run.score, locale),
                    detail: `${describe(null, run.difficulty, null)}, ${run.correct}/${run.total}, ${formatTime(run.durationMs, locale)}`,
                  }))}
                />
                <p className="mt-5 flex flex-wrap items-center justify-between gap-x-4 text-sm text-muted-foreground">
                  {de ? "Deine 50 besten Runden in diesem Browser." : "Your 50 best runs in this browser."}
                  <button type="button" className="min-h-11 font-semibold text-danger hover:underline" onClick={() => { setClearError(false); setConfirmClear(true); }}>{t("leaderboard.clear")}</button>
                </p>
              </>
            )
          ) : !board ? <BoardSkeleton />
            : !board.configured ? <BoardNote title={de ? "Bestenliste nicht erreichbar" : "The leaderboard is out of reach"}><p>{de ? "Bitte versuche es in einem Moment noch einmal." : "Please try again in a moment."}</p><Button variant="secondary" className="mt-4" onClick={() => setRetry((value) => value + 1)}>{de ? "Erneut laden" : "Try again"}</Button></BoardNote>
              : (
                <>
                  {board.scores.length === 0 ? (
                    <BoardNote title={period === "month" ? (de ? "Diesen Monat ist Platz 1 noch frei" : "Rank 1 is still free this month") : (de ? "Platz 1 ist noch frei" : "Rank 1 is still free")}>
                      <p>{de ? "Spiel eine Runde und sichere ihn dir." : "Play a run and claim it."}</p>
                      <Link href={filter === "all" ? "/" : `/play/${filter}`} className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 font-semibold text-primary-foreground">{filter === "all" ? (de ? "Spiel aussuchen" : "Choose a game") : (de ? "Jetzt spielen" : "Play now")}</Link>
                    </BoardNote>
                  ) : (
                    <Ranking
                      key={key} label={de ? "Weitere Plätze" : "Further ranks"}
                      entries={board.scores.map((score, index) => ({
                        key: `${score.name}-${score.game_id}-${index}`, rank: page * PAGE + index + 1, name: score.name, href: `/u/${encodeURIComponent(score.name)}`,
                        detail: filter === "advent-calendar" ? (de ? `${score.correct} von ${score.total} Türchen gelöst` : `${score.correct} of ${score.total} doors solved`) : describe(filter === "all" ? score.game_id : null, score.difficulty, score.duration_ms), value: formatNumber(score.score, locale),
                        game: filter === "all" ? score.game_id : undefined, own: user?.name.toLocaleLowerCase() === score.name.toLocaleLowerCase(),
                      }))}
                    />
                  )}
                  <Pager page={page} more={board.scores.length === PAGE} onPage={(next) => change({ page: next })} />
                  {!user && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-primary/10 p-4 sm:px-5">
                      <p className="min-w-0 flex-1 basis-52 text-[15px] font-medium">{de ? "Mit einem kostenlosen Konto zählen auch deine Punkte." : "With a free account your points count too."}</p>
                      <Link href="/settings#account" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">{t("account.signIn")}</Link>
                    </div>
                  )}
                  {filter === "advent-calendar" && <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{de ? "Hier zählen alle Türchen seit dem 1. Dezember zusammen, egal wann du sie geöffnet hast." : "All doors since 1 December are added up here, no matter when you opened them."}</p>}
                  {filter === "all" && <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{de ? "Punkte aus verschiedenen Spielen lassen sich schlecht vergleichen. Wähle ein Spiel für den direkten Vergleich." : "Points from different games are hard to compare. Choose one game for a direct comparison."}</p>}
                </>
              )}
      </div>
      <Modal open={confirmClear} onClose={() => { if (!clearing) setConfirmClear(false); }} title={de ? "Lokale Ergebnisse löschen?" : "Clear device results?"}>
        <p className="text-sm leading-relaxed text-muted-foreground">{de ? "Alle gespeicherten Spielrunden in diesem Browser werden gelöscht. Dein Online-Konto und veröffentlichte Ergebnisse bleiben erhalten." : "All saved runs in this browser will be removed. Your online account and published scores will remain."}</p>
        {clearError && <p role="alert" className="mt-3 text-sm text-danger">{de ? "Löschen hat nicht geklappt. Bitte versuche es erneut." : "Could not clear the results. Please try again."}</p>}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button data-autofocus variant="secondary" disabled={clearing} onClick={() => setConfirmClear(false)}>{de ? "Abbrechen" : "Cancel"}</Button>
          <Button variant="danger" disabled={clearing} onClick={() => void clear()}>{clearing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{de ? "Ergebnisse löschen" : "Clear results"}</Button>
        </div>
      </Modal>
    </div>
  );
}

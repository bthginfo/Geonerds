"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Swords } from "lucide-react";
import { BoardNote, BoardSkeleton, Pager, Ranking } from "@/components/leaderboard/ranking";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { DUEL_DRAW_POINTS, DUEL_WIN_POINTS, type DuelStanding } from "@/lib/community";
import { apiDuelStandings, type DuelStandingsResult } from "@/lib/community-online";
import type { GeoChallengeGameId } from "@/lib/challenges";
import { formatNumber } from "@/lib/utils";
import { useAuth } from "@/store/auth";

export function DuelBoard({ game, period, page, onPage }: {
  game: GeoChallengeGameId | "all";
  period: "all" | "month";
  page: number;
  onPage: (page: number) => void;
}) {
  const { locale } = useT();
  const user = useAuth((state) => state.user);
  const de = locale === "de";
  const key = `${game}:${period}:${page}`;
  const [response, setResponse] = useState<{ key: string; result: DuelStandingsResult | null }>({ key: "", result: null });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setResponse({ key, result: null });
    void apiDuelStandings(game, period, page, controller.signal).then((result) => {
      if (!controller.signal.aborted) setResponse({ key, result });
    });
    return () => { controller.abort(); };
  }, [game, period, page, retry, key]);

  const result = response.key === key ? response.result : null;
  const again = <Button type="button" variant="secondary" className="mt-4" onClick={() => setRetry((value) => value + 1)}>{de ? "Erneut versuchen" : "Try again"}</Button>;
  if (!result) return <BoardSkeleton />;
  if (!result.ok) return <BoardNote title={de ? "Duelle gerade nicht verfügbar" : "Duels are not available right now"}><p role="alert">{result.error === "network_error" ? (de ? "Die Verbindung ist unterbrochen." : "The connection was interrupted.") : (de ? "Die Rangliste ließ sich nicht laden." : "The standings could not be loaded.")}</p>{again}</BoardNote>;
  if (!result.configured) return <BoardNote title={de ? "Online-Duelle sind noch nicht verbunden" : "Online duels are not connected yet"}><p>{de ? "Ohne Verbindung zum Server gibt es keine gemeinsame Rangliste." : "Without a connection to the server there are no shared standings."}</p>{again}</BoardNote>;

  const line = (standing: DuelStanding) => (de
    ? `${standing.wins} ${standing.wins === 1 ? "Sieg" : "Siege"}, ${standing.draws} Remis, ${standing.losses} ${standing.losses === 1 ? "Niederlage" : "Niederlagen"}`
    : `${standing.wins} ${standing.wins === 1 ? "win" : "wins"}, ${standing.draws} ${standing.draws === 1 ? "draw" : "draws"}, ${standing.losses} ${standing.losses === 1 ? "loss" : "losses"}`);
  return (
    <section aria-label={de ? "Duell-Bestenliste" : "Duel standings"}>
      {result.standings.length === 0 ? (
        <BoardNote title={de ? "Der erste Rang ist noch offen" : "The first rank is still up for grabs"}>
          <p>{de ? "Hier zählt jedes Duell, sobald beide fertig gespielt haben." : "Every duel counts here once both sides have finished."}</p>
          <Link href="/challenges" className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-5 font-semibold text-primary-foreground"><Swords aria-hidden="true" className="h-4 w-4" />{de ? "Duell starten" : "Start a duel"}</Link>
        </BoardNote>
      ) : (
        <Ranking
          key={key} label={de ? "Weitere Plätze" : "Further ranks"} unit={de ? "Punkte" : "points"}
          entries={result.standings.map((standing) => ({
            key: standing.name, rank: standing.rank, name: standing.name, href: `/u/${encodeURIComponent(standing.name)}`,
            detail: line(standing), value: formatNumber(standing.points, locale), own: user?.name.toLowerCase() === standing.name.toLowerCase(),
          }))}
        />
      )}
      <Pager page={page} more={result.hasMore} onPage={onPage} />
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{de ? `${DUEL_WIN_POINTS} Punkte für einen Sieg, ${DUEL_DRAW_POINTS} Punkt für ein Remis. Es zählen nur beendete Duelle zwischen zwei angemeldeten Personen.` : `${DUEL_WIN_POINTS} points for a win, ${DUEL_DRAW_POINTS} point for a draw. Only finished duels between two signed-in players count.`}</p>
    </section>
  );
}

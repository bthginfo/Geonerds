"use client";

import { Clock3, Crown, Loader2, Send } from "lucide-react";
import Link from "next/link";
import type { GeoChallenge } from "@/lib/challenges";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";
import { cn, formatNumber, formatTime } from "@/lib/utils";
import { challengeError, isBotChallenge } from "./challenge-ui";

export interface ChallengeResultState {
  challenge: GeoChallenge;
  status: "sending" | "saved" | "error";
  error?: string;
  onRetry: () => void;
}

/** Both results face to face; the winner wears the crown. */
function Scoreboard({ challenge }: { challenge: GeoChallenge }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const [own, other] = [...challenge.attempts!].sort((a, b) => Number(b.mine) - Number(a.mine));
  if (!own || !other) return null;
  const outcome = challenge.viewerOutcome;
  const sides = [
    { attempt: own, won: outcome === "win", note: own.mine ? "" : own.guest ? (de ? "Gast" : "guest") : "" },
    { attempt: other, won: outcome === "loss", note: other.guest ? (de ? "Gast" : "guest") : "" },
  ];
  const rows: [string, (attempt: typeof own) => string][] = [
    [de ? "Richtig" : "Correct", (attempt) => `${attempt.correct} ${de ? "von" : "of"} ${attempt.total}`],
    [de ? "Zeit" : "Time", (attempt) => formatTime(attempt.durationMs, locale)],
  ];
  return (
    <table className="mt-4 w-full table-fixed text-center">
      <caption className="sr-only">{de ? "Vergleich beider Ergebnisse" : "Comparison of both results"}</caption>
      <colgroup><col /><col className="w-20" /><col /></colgroup>
      <thead>
        <tr className="align-bottom">
          {sides.map(({ attempt, won, note }, index) => [
            index === 1 && <td key="gap" />,
            <th key={attempt.name} scope="col" className="break-words px-1 pb-1 text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
              {won && <Crown className="mx-auto mb-1 h-6 w-6 fill-amber-400 text-amber-500" aria-hidden />}
              {attempt.mine ? (de ? "Du" : "You") : attempt.name}{note && <span className="block font-normal text-muted-foreground">{note}</span>}
            </th>,
          ])}
        </tr>
      </thead>
      <tbody>
        <tr>
          <td className={cn("font-display text-4xl font-bold leading-none tabular-nums", outcome === "loss" && "text-muted-foreground")}>{formatNumber(own.score, locale)}</td>
          <th scope="row" className="text-[13px] font-normal text-muted-foreground">{t("common.score")}</th>
          <td className={cn("font-display text-4xl font-bold leading-none tabular-nums", outcome === "win" && "text-muted-foreground")}>{formatNumber(other.score, locale)}</td>
        </tr>
        {rows.map(([label, value]) => <tr key={label}><td className="pt-2 text-[15px] font-medium tabular-nums">{value(own)}</td><th scope="row" className="pt-2 text-[13px] font-normal text-muted-foreground">{label}</th><td className="pt-2 text-[15px] font-medium tabular-nums">{value(other)}</td></tr>)}
      </tbody>
    </table>
  );
}

export function ChallengeResultPanel({ challenge, status, error, onRetry }: ChallengeResultState) {
  const { locale } = useT();
  const de = locale === "de";
  const resolved = status === "saved" && challenge.status === "resolved";
  const bot = isBotChallenge(challenge);
  const outcome = challenge.viewerOutcome;
  const rival = challenge.opponentName || (de ? "dein Gegenüber" : "your opponent");
  const title = status === "sending" ? (de ? "Ergebnis wird gesendet …" : "Sending your result …")
    : status === "error" ? (de ? "Dein Ergebnis ist noch nicht angekommen" : "Your result has not arrived yet")
      : resolved ? (outcome === "win" ? (de ? `Gewonnen gegen ${rival}` : `You beat ${rival}`) : outcome === "loss" ? (de ? `${rival} gewinnt` : `${rival} wins`) : (de ? "Unentschieden" : "It is a draw"))
        : bot ? (de ? "Der Vergleich mit GeoBot wird geladen" : "Loading the comparison with GeoBot")
          : (de ? `Jetzt ist ${rival} dran` : `Now it is up to ${rival}`);
  const unranked = bot || challenge.viewerIsGuest || challenge.opponentIsGuest;
  const Icon = status === "sending" || (bot && !resolved && status !== "error") ? Loader2 : status === "error" ? Send : Clock3;
  return (
    <section aria-label={de ? "Ergebnis des Duells" : "Duel result"} className={cn("mb-5 rounded-3xl p-5 text-left ring-1 ring-inset", resolved && outcome === "win" ? "bg-amber-100 text-amber-950 ring-amber-300 [--muted-foreground:oklch(0.42_0.06_70)] dark:bg-amber-400/15 dark:text-amber-50 dark:ring-amber-400/30 dark:[--muted-foreground:oklch(0.84_0.05_85)]" : "bg-card ring-border/60")}>
      <h2 aria-live="polite" className="flex items-center justify-center gap-2.5 text-center font-display text-2xl font-bold leading-tight">{!resolved && <Icon className={cn("h-5 w-5 shrink-0 text-primary", Icon === Loader2 && "animate-spin motion-reduce:animate-none")} aria-hidden />}<span className="min-w-0 break-words [overflow-wrap:anywhere]">{title}</span></h2>
      {status === "error" ? (
        <><p role="alert" className="mt-2 text-center text-[15px] leading-relaxed">{challengeError(error, locale)}</p><Button className="mt-4 w-full" onClick={onRetry}>{de ? "Noch einmal senden" : "Send again"}</Button><p className="mt-2 text-center text-sm text-muted-foreground">{de ? "Deine Antworten bleiben gespeichert, du spielst nicht noch einmal." : "Your answers are kept, you do not play again."}</p></>
      ) : status === "saved" && !resolved && !bot ? (
        <p className="mx-auto mt-2 max-w-md text-center text-[15px] leading-relaxed text-muted-foreground">{de ? "Dein Versuch ist gespeichert. Den Vergleich siehst du, sobald ihr beide fertig seid." : "Your attempt is saved. The comparison appears once you have both finished."}</p>
      ) : null}
      {resolved && challenge.attempts && <Scoreboard challenge={challenge} />}
      {resolved && (unranked || bot) && <p className="mt-4 text-center text-sm text-muted-foreground">{bot ? (de ? "Training, zählt nicht für die Duell-Bestenliste." : "Training, does not count for the duel leaderboard.") : (de ? "Gastspiel, zählt nicht für die Duell-Bestenliste." : "Guest game, does not count for the duel leaderboard.")}</p>}
      {bot && resolved && <p className="mt-1 text-center"><Link href="/challenges?opponentType=bot" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{de ? "Neues Duell gegen GeoBot" : "New duel against GeoBot"}</Link></p>}
    </section>
  );
}

"use client";

import type { GeoChallenge } from "@/lib/challenges";
import { useT } from "@/i18n/I18nProvider";
import { getGame } from "@/games/registry";
import { challengeBotLabel, isBotChallenge } from "./challenge-ui";

/** The settings both sides play with. */
export function ChallengeSummary({ challenge, showGame = false }: { challenge: GeoChallenge; showGame?: boolean }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const game = getGame(challenge.gameId);
  const bot = isBotChallenge(challenge);
  const items: [string, string][] = [];
  if (showGame) items.push([de ? "Spiel" : "Game", t(`games.${challenge.gameId}.name`)]);
  items.push([t("setup.rounds"), challenge.rounds === 0 ? t("setup.all") : String(challenge.rounds)]);
  items.push([bot ? (de ? "Fragen" : "Questions") : t("common.difficulty"), t(`difficulty.${challenge.difficulty}`)]);
  if (bot) items.push(["GeoBot", challengeBotLabel(challenge, locale)]);
  if ((game?.modes?.length ?? 1) > 1) items.push([t("common.mode"), t(`mode.${challenge.mode}`)]);
  if (game?.variants) items.push([t(game.variants.labelKey), t(`scope.${challenge.variant}`)]);
  items.push([de ? "Zeitlimit" : "Time limit", challenge.timed ? (de ? "Ja" : "Yes") : (de ? "Nein" : "No")]);
  return (
    <dl className="flex min-w-0 flex-wrap gap-x-8 gap-y-3">
      {items.map(([label, value]) => <div key={`${label}:${value}`} className="min-w-0"><dt className="text-[13px] leading-snug text-muted-foreground">{label}</dt><dd className="break-words font-semibold leading-snug">{value}</dd></div>)}
    </dl>
  );
}

export function ChallengeRules({ bot = false }: { bot?: boolean }) {
  const { locale } = useT();
  const de = locale === "de";
  const rules = bot
    ? de
      ? ["GeoBot spielt dieselben Fragen mit einer Leistung, die vor deinem Versuch feststeht. Er richtet sich nicht nach deinem Ergebnis.", "Ihr habt je einen Versuch, ohne Neustart. Den Vergleich siehst du danach.", "Mehr Punkte gewinnen. Bei Gleichstand zählen richtige Antworten, dann die kürzere Zeit.", "Duelle gegen GeoBot zählen nicht für die Duell-Bestenliste."]
      : ["GeoBot plays the same questions with a performance that is fixed before your attempt. It does not react to your result.", "One attempt each, no restart. You see the comparison afterwards.", "The higher score wins. Ties are decided by right answers, then by the shorter time.", "Duels against GeoBot do not count for the duel leaderboard."]
    : de
      ? ["Beide bekommen dieselben Fragen in derselben Reihenfolge und haben einen Versuch, ohne Neustart.", "Drei Tage zum Annehmen, danach sieben Tage zum Spielen.", "Den Vergleich seht ihr, sobald beide fertig sind.", "Mehr Punkte gewinnen. Bei Gleichstand zählen richtige Antworten, dann die kürzere Zeit. Ist alles gleich, endet es unentschieden."]
      : ["Both of you get the same questions in the same order and have one attempt, no restart.", "Three days to accept, then seven days to play.", "The comparison appears once both have finished.", "The higher score wins. Ties are decided by right answers, then by the shorter time. If all is equal, it is a draw."];
  return <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>;
}

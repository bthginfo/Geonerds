"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Play, TriangleAlert } from "lucide-react";
import { GameHelpContent } from "@/components/game/game-help";
import { SetupFrame } from "@/components/game/setup-screen";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { GameConfig } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import type { GeoChallenge } from "@/lib/challenges";
import { ChallengeRules, ChallengeSummary } from "./challenge-summary";
import { challengeError, isBotChallenge } from "./challenge-ui";

/** The page before a duel: the same frame as every game, with fixed settings and one attempt. */
export function ChallengeStart({ config, challenge, busy, blocked, error, onStart }: { config: GameConfig; challenge: GeoChallenge; busy: boolean; blocked: boolean; error?: string; onStart: () => void }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const [help, setHelp] = useState(false);
  const bot = isBotChallenge(challenge);
  const guest = challenge.viewerIsGuest || challenge.opponentIsGuest;
  return (
    <SetupFrame
      config={config} back={{ href: `/challenges?invite=${encodeURIComponent(challenge.id)}`, label: de ? "Zurück zum Duell" : "Back to the duel" }} onHelp={() => setHelp(true)} label={de ? "Einstellungen des Duells" : "Duel settings"}
      intro={(
        <>
          <h1 className="text-balance break-words font-display text-[2.1rem] font-bold leading-[1.02] [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl">{de ? `Du gegen ${challenge.opponentName}` : `You against ${challenge.opponentName}`}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground lg:text-base">{t(`games.${config.id}.name`)}. {t(`games.${config.id}.short`)}</p>
          {(bot || guest) && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{bot ? (de ? "Training, zählt nicht für die Duell-Bestenliste." : "Training, does not count for the duel leaderboard.") : (de ? "Gastspiel, zählt nicht für die Duell-Bestenliste." : "Guest game, does not count for the duel leaderboard.")}</p>}
        </>
      )}
      bar={<Button size="lg" data-start className="min-w-0 flex-1 rounded-2xl text-lg shadow-lg shadow-primary/25" disabled={busy || blocked} onClick={onStart}>{busy ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden /> : <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden />}{busy ? (de ? "Einen Moment …" : "One moment …") : (de ? "Duell starten" : "Start the duel")}</Button>}
    >
      <ChallengeSummary challenge={challenge} />
      <p className="flex items-start gap-3 rounded-2xl bg-amber-100 p-4 text-[15px] font-medium leading-relaxed text-amber-950 dark:bg-amber-400/15 dark:text-amber-50"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{de ? "Du hast genau einen Versuch. Bleib auf der Seite, bis dein Ergebnis gespeichert ist." : "You have exactly one attempt. Stay on the page until your result is saved."}</p>
      <ChallengeRules bot={bot} />
      {error && <p role="alert" className="rounded-2xl bg-danger/10 p-4 text-sm leading-relaxed text-danger">{challengeError(error, locale)}</p>}
      <Modal game={config.id} open={help} onClose={() => setHelp(false)} title={t(`games.${config.id}.name`)}>
        <GameHelpContent gameId={config.id} />
        <Button className="mt-4 w-full" onClick={() => setHelp(false)}>{t("common.gotIt")}</Button>
      </Modal>
    </SetupFrame>
  );
}

/** Shown instead of the game when this duel cannot be played by the visitor. */
export function ChallengeUnavailable({ error, challengeId, children }: { error: string; challengeId: string | null; children?: React.ReactNode }) {
  const { locale } = useT();
  const de = locale === "de";
  return (
    <div className="geo-page flex flex-1 items-center justify-center">
      <div className="w-full max-w-md rounded-3xl bg-card p-6 ring-1 ring-inset ring-border/60">
        <h1 className="font-display text-3xl font-bold leading-tight">{de ? "Dieses Duell kannst du nicht spielen" : "You cannot play this duel"}</h1>
        <p role="alert" className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{challengeError(error, locale)}</p>
        <Link href={challengeId ? `/challenges?invite=${encodeURIComponent(challengeId)}` : "/challenges"} className="mt-4 inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 font-semibold text-primary-foreground">{challengeId ? (de ? "Duell ansehen" : "See the duel") : (de ? "Alle Duelle" : "All duels")}</Link>
        {children}
      </div>
    </div>
  );
}

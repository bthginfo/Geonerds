"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { CircleHelp, Timer } from "lucide-react";
import type { GameId } from "@/lib/types";
import { useT } from "@/i18n/I18nProvider";
import { useSettings } from "@/store/settings";
import { getGame } from "@/games/registry";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SwitchRow } from "@/components/ui/switch";
import { HowToText } from "./how-to-text";

interface GameInfo {
  gameId: GameId;
  open: () => void;
  /** Practising mistakes: only these question keys. */
  only?: ReadonlySet<string>;
}
const GameHelpContext = createContext<GameInfo | null>(null);

/** The game being played, for shared parts such as the top bar. */
export const useGameInfo = () => useContext(GameHelpContext);

/** All rounds, or only the missed ones while a player practises mistakes. `keyOf` must match the keys of the review list. */
export function usePracticeRounds<T>(rounds: readonly T[], keyOf: (round: T) => string): readonly T[] {
  const only = useContext(GameHelpContext)?.only;
  return only ? rounds.filter((round) => only.has(keyOf(round))) : rounds;
}

export function GameHelpProvider({ gameId, timed, only, children }: { gameId: GameId; timed: boolean; only?: ReadonlySet<string>; children: React.ReactNode }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ gameId, only, open: () => setOpen(true) }), [gameId, only]);
  return <GameHelpContext.Provider value={value}>
    {children}
    <Modal game={gameId} open={open} onClose={() => setOpen(false)} title={t(`games.${gameId}.name`)}>
      <GameHelpContent gameId={gameId} />
      {timed && <p className="mt-4 flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-sm leading-relaxed text-foreground"><Timer className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{locale === "de" ? "Der Timer läuft weiter, während diese Hilfe geöffnet ist." : "The timer keeps running while this help is open."}</p>}
      <Button className="mt-5 w-full" onClick={() => setOpen(false)}>{locale === "de" ? "Zurück zum Spiel" : "Back to game"}</Button>
    </Modal>
  </GameHelpContext.Provider>;
}

export function GameHelpButton() {
  const info = useContext(GameHelpContext);
  const { t } = useT();
  if (!info) return null;
  return <button type="button" onClick={info.open} aria-label={t("nav.howto")} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><CircleHelp className="h-5 w-5" aria-hidden /></button>;
}

export function GameHelpContent({ gameId }: { gameId: GameId }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const sound = useSettings((state) => state.sound);
  const haptics = useSettings((state) => state.haptics);
  const setSound = useSettings((state) => state.setSound);
  const setHaptics = useSettings((state) => state.setHaptics);
  const quickNext = useSettings((state) => state.quickNext);
  const setQuickNext = useSettings((state) => state.setQuickNext);
  const note = getGame(gameId)?.setupNoteKey;
  return <>
    <HowToText text={t(`howto.${gameId}`)} />
    {note && <p className="mt-3 rounded-xl bg-muted/70 p-3 text-sm leading-relaxed text-muted-foreground">{t(note)}</p>}
    <h3 id="help-feedback" className="mt-6 font-display text-lg font-bold leading-tight">{de ? "Beim Spielen" : "While you play"}</h3>
    <div role="group" aria-labelledby="help-feedback" className="mt-2.5 divide-y divide-border/60 overflow-hidden rounded-2xl bg-muted/70">
      <SwitchRow label={de ? "Schnell weiter" : "Quick next"} hint={de ? "Nach richtigen Antworten kommt sofort die nächste Frage" : "After right answers the next question follows at once"} on={quickNext} onChange={setQuickNext} />
      <SwitchRow label={de ? "Töne" : "Sounds"} on={sound} onChange={setSound} />
      <SwitchRow label="Vibration" hint={de ? "Wenn dein Gerät das kann" : "If your device supports it"} on={haptics} onChange={setHaptics} />
    </div>
  </>;
}

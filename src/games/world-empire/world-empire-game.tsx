"use client";

import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar } from "@/components/game/hud";
import { useT } from "@/i18n/I18nProvider";

/** Placeholder until the full game lands. */
export function WorldEmpireGame(handlers: PlayHandlers) {
  const { t } = useT();
  return <GameTopBar title={t("games.world-empire.name")} onExit={handlers.onExit} />;
}

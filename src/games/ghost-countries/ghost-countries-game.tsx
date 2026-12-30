"use client";

import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar } from "@/components/game/hud";
import { useT } from "@/i18n/I18nProvider";

export function GhostCountriesGame(handlers: PlayHandlers) {
  const { t } = useT();
  return <GameTopBar title={t("games.ghost-countries.name")} onExit={handlers.onExit} />;
}

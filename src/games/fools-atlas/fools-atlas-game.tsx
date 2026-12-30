"use client";

import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar } from "@/components/game/hud";
import { useT } from "@/i18n/I18nProvider";

export function FoolsAtlasGame(handlers: PlayHandlers) {
  const { t } = useT();
  return <GameTopBar title={t("games.fools-atlas.name")} onExit={handlers.onExit} />;
}

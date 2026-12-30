"use client";

import { GameTopBar } from "@/components/game/hud";
import type { PlayHandlers } from "@/components/game/game-shell";
import { useWorld } from "@/games/jigsaw/region-map";
import { GameLoadState } from "@/games/load-state";
import { useT } from "@/i18n/I18nProvider";
import { GhostNight } from "./ghost-night";

export function GhostCountriesGame(handlers: PlayHandlers) {
  const { t } = useT();
  const { world, failed } = useWorld("50m");
  if (world) return <GhostNight handlers={handlers} world={world} />;
  return (
    <div className="dark night-ground fixed inset-0 z-[45] flex flex-col text-foreground">
      <GameTopBar title={t("games.ghost-countries.name")} onExit={handlers.onExit} />
      <GameLoadState onExit={handlers.onExit} failed={failed} />
    </div>
  );
}

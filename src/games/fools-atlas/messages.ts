import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const FOOLS_ATLAS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.fools-atlas.name": "Fool’s Atlas",
    "games.fools-atlas.short": "Every map hides a prank. Can you spot it?",
    "howto.fools-atlas": "To be written.\nPoints: To be written.",
    "foolsatlas.setupNote": "To be written.",
  },
  de: {
    "games.fools-atlas.name": "Atlas-Streiche",
    "games.fools-atlas.short": "Auf jeder Karte steckt ein Scherz. Findest du ihn?",
    "howto.fools-atlas": "Folgt.\nPunkte: Folgt.",
    "foolsatlas.setupNote": "Folgt.",
  },
};

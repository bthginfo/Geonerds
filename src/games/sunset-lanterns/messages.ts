import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const SUNSET_LANTERNS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.sunset-lanterns.name": "Lantern Light",
    "games.sunset-lanterns.short": "Where will the sun set next?",
    "howto.sunset-lanterns": "To be written.\nPoints: To be written.",
    "sunsetlanterns.setupNote": "To be written.",
  },
  de: {
    "games.sunset-lanterns.name": "Laternenlicht",
    "games.sunset-lanterns.short": "Wo geht die Sonne als Nächstes unter?",
    "howto.sunset-lanterns": "Folgt.\nPunkte: Folgt.",
    "sunsetlanterns.setupNote": "Folgt.",
  },
};

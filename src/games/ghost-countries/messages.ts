import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const GHOST_COUNTRIES_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.ghost-countries.name": "Ghost Countries",
    "games.ghost-countries.short": "They no longer exist. Where do they haunt today?",
    "howto.ghost-countries": "To be written.\nPoints: To be written.",
    "ghostcountries.setupNote": "To be written.",
  },
  de: {
    "games.ghost-countries.name": "Geisterländer",
    "games.ghost-countries.short": "Es gibt sie nicht mehr. Wo spuken sie heute?",
    "howto.ghost-countries": "Folgt.\nPunkte: Folgt.",
    "ghostcountries.setupNote": "Folgt.",
  },
};

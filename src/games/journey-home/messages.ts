import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const JOURNEY_HOME_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.journey-home.name": "The Great Journey Home",
    "games.journey-home.short": "Get everyone home by train in time for dinner.",
    "howto.journey-home": "To be written.\nPoints: To be written.",
    "journeyhome.setupNote": "To be written.",
  },
  de: {
    "games.journey-home.name": "Die große Heimreise",
    "games.journey-home.short": "Bring alle mit dem Zug pünktlich zum Neujahrsessen.",
    "howto.journey-home": "Folgt.\nPunkte: Folgt.",
    "journeyhome.setupNote": "Folgt.",
  },
};

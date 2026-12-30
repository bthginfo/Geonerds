import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const MIDSUMMER_SUN_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.midsummer-sun.name": "Midsummer Sun",
    "games.midsummer-sun.short": "How long is it light today? Turn the flower wreath.",
    "howto.midsummer-sun": "To be written.\nPoints: To be written.",
    "midsummersun.setupNote": "To be written.",
  },
  de: {
    "games.midsummer-sun.name": "Mittsommersonne",
    "games.midsummer-sun.short": "Wie lange ist es heute hell? Dreh am Blumenkranz.",
    "howto.midsummer-sun": "Folgt.\nPunkte: Folgt.",
    "midsummersun.setupNote": "Folgt.",
  },
};

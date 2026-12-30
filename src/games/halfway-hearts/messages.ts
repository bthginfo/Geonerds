import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const HALFWAY_HEARTS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.halfway-hearts.name": "Halfway Hearts",
    "games.halfway-hearts.short": "Where exactly is halfway between two cities?",
    "howto.halfway-hearts": "To be written.\nPoints: To be written.",
    "halfwayhearts.setupNote": "To be written.",
  },
  de: {
    "games.halfway-hearts.name": "Herz in der Mitte",
    "games.halfway-hearts.short": "Wo liegt genau die Mitte zwischen zwei Städten?",
    "howto.halfway-hearts": "Folgt.\nPunkte: Folgt.",
    "halfwayhearts.setupNote": "Folgt.",
  },
};

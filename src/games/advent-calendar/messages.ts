import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const ADVENT_CALENDAR_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.advent-calendar.name": "Advent Calendar",
    "games.advent-calendar.short": "A little puzzle every day from 1 to 24 December.",
    "howto.advent-calendar": "To be written.\nPoints: To be written.",
    "adventcalendar.setupNote": "To be written.",
  },
  de: {
    "games.advent-calendar.name": "Adventskalender",
    "games.advent-calendar.short": "Vom 1. bis 24. Dezember jeden Tag ein Rätsel.",
    "howto.advent-calendar": "Folgt.\nPunkte: Folgt.",
    "adventcalendar.setupNote": "Folgt.",
  },
};

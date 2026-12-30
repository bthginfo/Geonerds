import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const ADVENT_CALENDAR_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.advent-calendar.name": "Advent Calendar",
    "games.advent-calendar.short": "A little puzzle every day from 1 to 24 December.",
    "howto.advent-calendar": "One more window opens on every day of December. A different puzzle waits behind each: biscuits in the shape of countries, a sleigh to stop, a flag to knit.\nDoors: Today’s door glows. You can catch up on the ones you missed, and new ones open at midnight.\nPoints: Up to 300 for each door you solve. The better your answer, the more. A good try still earns up to 100.\nOnce: The first go at a door counts. You can look at it again afterwards.",
    "adventcalendar.setupNote": "The calendar is the same for everybody and new every year. Outside December you can open the last one, all 24 doors at once.",
  },
  de: {
    "games.advent-calendar.name": "Adventskalender",
    "games.advent-calendar.short": "Vom 1. bis 24. Dezember jeden Tag ein Rätsel.",
    "howto.advent-calendar": "Jeden Tag im Dezember geht ein Fenster mehr auf. Dahinter wartet immer ein anderes Rätsel: Plätzchen in Länderform, ein Schlitten zum Anhalten, eine Flagge zum Stricken.\nTürchen: Das von heute leuchtet. Verpasste kannst du nachholen, um Mitternacht kommt das nächste.\nPunkte: Bis zu 300 für jedes gelöste Türchen. Je besser die Antwort, desto mehr. Auch ein guter Versuch bringt bis zu 100.\nEinmal: Der erste Versuch zählt. Ansehen kannst du dir das Türchen danach immer wieder.",
    "adventcalendar.setupNote": "Der Kalender ist für alle gleich und jedes Jahr neu. Außerhalb des Dezembers kannst du den letzten öffnen, alle 24 Türchen auf einmal.",
  },
};

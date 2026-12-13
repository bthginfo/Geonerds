import type { Locale } from "@/lib/types";

export const FLAG_SCRATCH_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.flag-scratch.name": "Flag Scratch",
    "games.flag-scratch.short": "Scratch a hidden flag free bit by bit. Name it before you reveal too much.",
    "howto.flag-scratch": "Scratch a hidden flag free bit by bit. Name it before you reveal too much.",
    "flagscratch.setupNote": "The less of the flag you uncover, the more points you keep.",
  },
  de: {
    "games.flag-scratch.name": "Flaggen-Rubbellos",
    "games.flag-scratch.short": "Rubble eine verdeckte Flagge Stück für Stück frei und errate sie, bevor du zu viel siehst.",
    "howto.flag-scratch": "Rubble eine verdeckte Flagge Stück für Stück frei und errate sie, bevor du zu viel siehst.",
    "flagscratch.setupNote": "Je weniger du von der Flagge freilegst, desto mehr Punkte behältst du.",
  },
};

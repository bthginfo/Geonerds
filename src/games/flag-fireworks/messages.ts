import type { Locale } from "@/lib/types";

export const FLAG_FIREWORKS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.flag-fireworks.name": "Flag Fireworks",
    "games.flag-fireworks.short": "Name the flag before the sparks fade.",
    "howto.flag-fireworks": "A rocket rises and bursts into a flag made of sparks. Pick the right country out of four, best while the flag still glows. There are twelve rockets.\nPoints: 100 for a right answer and 50 more while the flag glows. Every right answer in a row adds 10, up to 50. All of it times the level.\nLevels: The flag glows for 5 seconds on Easy, 3 on Medium and 1.8 on Hard, where it also has fewer sparks.\nPractice: The flag stays in the sky.",
    "flagfireworks.setupNote": "Black shines grey in the night sky. Flags that look almost the same never appear together.",
    "flagfireworks.sky": "Night sky with a flag made of sparks", "flagfireworks.ask": "Which country is this?", "flagfireworks.wait": "Here comes the rocket…", "flagfireworks.glow": "Glow bonus", "flagfireworks.wrong": "That was {country}.", "flagfireworks.finish": "See result", "flagfireworks.detailPractice": "{n} of {total} flags recognised.",
  },
  de: {
    "games.flag-fireworks.name": "Flaggenfeuerwerk",
    "games.flag-fireworks.short": "Nenne die Flagge, bevor die Funken verglühen.",
    "howto.flag-fireworks": "Eine Rakete steigt auf und zerplatzt zu einer Flagge aus Funken. Wähle aus vier Ländern das richtige, am besten, solange die Flagge noch leuchtet. Es gibt zwölf Raketen.\nPunkte: 100 für eine richtige Antwort und 50 mehr, solange die Flagge leuchtet. Jede richtige Antwort in Folge bringt 10 dazu, höchstens 50. Alles mal Stufe.\nStufen: Die Flagge leuchtet auf Leicht 5 Sekunden, auf Mittel 3 und auf Schwer 1,8, dort auch mit weniger Funken.\nÜben: Die Flagge bleibt am Himmel stehen.",
    "flagfireworks.setupNote": "Schwarz leuchtet am Nachthimmel grau. Flaggen, die fast gleich aussehen, stehen nie zusammen zur Wahl.",
    "flagfireworks.sky": "Nachthimmel mit einer Flagge aus Funken", "flagfireworks.ask": "Welches Land ist das?", "flagfireworks.wait": "Die Rakete steigt…", "flagfireworks.glow": "Leuchtbonus", "flagfireworks.wrong": "Das war {country}.", "flagfireworks.finish": "Ergebnis ansehen", "flagfireworks.detailPractice": "{n} von {total} Flaggen erkannt.",
  },
};

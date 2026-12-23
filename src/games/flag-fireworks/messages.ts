import type { Locale } from "@/lib/types";

export const FLAG_FIREWORKS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.flag-fireworks.name": "Flag Fireworks",
    "games.flag-fireworks.short": "Rockets burst into glowing flags. Name the country before the sparks fade.",
    "games.flag-fireworks.desc": "Every rocket paints a flag in the night sky for a moment. Recognise it while it still glows and collect the bonus.",
    "games.flag-fireworks.tagline": "Twelve rockets, twelve flags.",
    "howto.flag-fireworks": "A rocket rises and bursts into a flag made of sparks. Choose the right country out of four. The flag only glows for a moment: 5 seconds on Easy, 3 on Medium and 1.8 on Hard, where it also has fewer sparks. You can still answer after it has faded, but the glow bonus is gone. There are twelve rockets. A right answer is worth 100 points, 50 more while the flag glows, plus 10 for every right answer in a row before it, up to 50, all multiplied by the difficulty. In practice the flag stays in the sky.",
    "flagfireworks.setupNote": "Black shines grey in the night sky. Flags that look almost the same never appear together.",
    "flagfireworks.sky": "Night sky with a flag made of sparks", "flagfireworks.ask": "Which country is this?", "flagfireworks.wait": "Here comes the rocket…",
    "flagfireworks.right": "{country}!", "flagfireworks.glow": "Glow bonus", "flagfireworks.wrong": "That was {country}.",
    "flagfireworks.next": "Next rocket", "flagfireworks.finish": "See result",
    "flagfireworks.detail": "{n} of {total} flags recognised, {score} points.", "flagfireworks.detailPractice": "{n} of {total} flags recognised.",
  },
  de: {
    "games.flag-fireworks.name": "Flaggenfeuerwerk",
    "games.flag-fireworks.short": "Raketen zerplatzen zu leuchtenden Flaggen. Nenne das Land, bevor die Funken verglühen.",
    "games.flag-fireworks.desc": "Jede Rakete malt für einen Moment eine Flagge in den Nachthimmel. Erkenne sie, solange sie leuchtet, und hol dir den Bonus.",
    "games.flag-fireworks.tagline": "Zwölf Raketen, zwölf Flaggen.",
    "howto.flag-fireworks": "Eine Rakete steigt auf und zerplatzt zu einer Flagge aus Funken. Wähle aus vier Ländern das richtige. Die Flagge leuchtet nur kurz: 5 Sekunden auf Leicht, 3 auf Mittel und 1,8 auf Schwer, dort auch mit weniger Funken. Du kannst auch danach noch antworten, aber der Leuchtbonus ist dann weg. Es gibt zwölf Raketen. Eine richtige Antwort bringt 100 Punkte, 50 mehr, solange die Flagge leuchtet, dazu 10 für jede richtige Antwort in Folge davor, höchstens 50, alles mal Schwierigkeit. Beim Üben bleibt die Flagge am Himmel.",
    "flagfireworks.setupNote": "Schwarz leuchtet am Nachthimmel grau. Flaggen, die fast gleich aussehen, stehen nie zusammen zur Wahl.",
    "flagfireworks.sky": "Nachthimmel mit einer Flagge aus Funken", "flagfireworks.ask": "Welches Land ist das?", "flagfireworks.wait": "Die Rakete steigt…",
    "flagfireworks.right": "{country}!", "flagfireworks.glow": "Leuchtbonus", "flagfireworks.wrong": "Das war {country}.",
    "flagfireworks.next": "Nächste Rakete", "flagfireworks.finish": "Ergebnis ansehen",
    "flagfireworks.detail": "{n} von {total} Flaggen erkannt, {score} Punkte.", "flagfireworks.detailPractice": "{n} von {total} Flaggen erkannt.",
  },
};

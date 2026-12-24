import type { Locale } from "@/lib/types";

export const MIDNIGHT_CHASE_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.midnight-chase.name": "Midnight Chase",
    "games.midnight-chase.short": "In which city does the New Year begin right now?",
    "howto.midnight-chase": "You see what time it is in one city. In exactly one of the cities on the map the new year begins at this moment. Find it before the countdown reaches zero.\nRounds: Twelve rounds follow the New Year in its real order, from the Pacific to the Americas. After each answer you see the local time everywhere, and the golden band shows where midnight is.\nPoints: 100 for a right answer. Every right answer in a row adds 10, up to 50. All of it times the level.\nLevels: On Easy the golden band is always visible. On Hard the cities lie only a few time zones apart, some with half-hour offsets.\nPractice: There is no countdown.",
    "midnightchase.setupNote": "Rule of thumb: the further east, the earlier the new year begins. Real time zones have a few surprises.",
    "midnightchase.clock": "In {city} it is now", "midnightchase.ask": "Where does {year} begin right now?",
    "midnightchase.map": "World map with the cities to choose from", "midnightchase.left": "{n} seconds left", "midnightchase.wrong": "Midnight strikes in {city}.", "midnightchase.time": "Time's up! Midnight strikes in {city}.", "midnightchase.finish": "See result", "midnightchase.detailPractice": "{n} of {total} midnights found.",
  },
  de: {
    "games.midnight-chase.name": "Mitternachtsjagd",
    "games.midnight-chase.short": "In welcher Stadt beginnt gerade das neue Jahr?",
    "howto.midnight-chase": "Du siehst, wie spät es in einer Stadt ist. In genau einer der Städte auf der Karte beginnt in diesem Moment das neue Jahr. Finde sie, bevor der Countdown bei null ist.\nRunden: Zwölf Runden folgen dem neuen Jahr in der echten Reihenfolge, vom Pazifik bis Amerika. Nach jeder Antwort siehst du überall die Ortszeit, und das goldene Band zeigt, wo Mitternacht ist.\nPunkte: 100 für eine richtige Antwort. Jede richtige Antwort in Folge bringt 10 dazu, höchstens 50. Alles mal Stufe.\nStufen: Auf Leicht ist das goldene Band immer zu sehen. Auf Schwer liegen die Städte nur wenige Zeitzonen auseinander, manche um eine halbe Stunde versetzt.\nÜben: Es gibt keinen Countdown.",
    "midnightchase.setupNote": "Faustregel: Je weiter im Osten, desto früher beginnt das neue Jahr. Die echten Zeitzonen haben ein paar Überraschungen.",
    "midnightchase.clock": "In {city} ist es jetzt", "midnightchase.ask": "Wo beginnt genau jetzt {year}?",
    "midnightchase.map": "Weltkarte mit den Städten zur Auswahl", "midnightchase.left": "Noch {n} Sekunden", "midnightchase.wrong": "Mitternacht ist es in {city}.", "midnightchase.time": "Zeit vorbei! Mitternacht ist es in {city}.", "midnightchase.finish": "Ergebnis ansehen", "midnightchase.detailPractice": "{n} von {total} Mitternächten gefunden.",
  },
};

import type { Locale } from "@/lib/types";

export const ADVENT_DOORS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.advent-doors.name": "24 Doors",
    "games.advent-doors.short": "Open the calendar doors and guess where each winter custom comes from.",
    "games.advent-doors.desc": "A straw goat, a skating Mass, a log full of presents: behind every door is a real custom from one country. Which one?",
    "games.advent-doors.tagline": "A custom behind every door.",
    "howto.advent-doors": "Pick any door in the calendar. Behind it you read about a real winter or Christmas custom, without the name of the country. Choose the right one out of four countries. If you are stuck, take the second clue. A right answer is worth 100 points, or 50 after the second clue, plus 10 points for every right answer in a row before it, up to 50. After each answer you learn a little more about the custom. You can play 12 or all 24 doors.",
    "adventdoors.setupNote": "All customs are real. There are more than 24, so the next calendar holds new ones.",
    "adventdoors.pick": "Which door do you open?",
    "adventdoors.door": "Door {n}", "adventdoors.opened": "Door {n}, open: {country}",
    "adventdoors.where": "Where is this the custom?",
    "adventdoors.hint": "Second clue (half the points)", "adventdoors.hintPractice": "Second clue",
    "adventdoors.right": "Right, it's {country}!", "adventdoors.wrong": "It's {country}.",
    "adventdoors.next": "Back to the calendar", "adventdoors.finish": "See result",
    "adventdoors.detail": "{n} of {total} customs placed, {score} points.", "adventdoors.detailPractice": "{n} of {total} customs placed.",
  },
  de: {
    "games.advent-doors.name": "24 Türchen",
    "games.advent-doors.short": "Öffne die Türchen und errate, aus welchem Land der Winterbrauch dahinter kommt.",
    "games.advent-doors.desc": "Ein Bock aus Stroh, eine Messe auf Rollschuhen, ein Holzklotz voller Geschenke: Hinter jedem Türchen steckt ein echter Brauch aus einem Land. Aus welchem?",
    "games.advent-doors.tagline": "Hinter jedem Türchen ein Brauch.",
    "howto.advent-doors": "Such dir ein Türchen im Kalender aus. Dahinter liest du von einem echten Winter- oder Weihnachtsbrauch, ohne den Namen des Landes. Wähle aus vier Ländern das richtige. Wenn du nicht weiterweißt, hol dir den zweiten Hinweis. Eine richtige Antwort bringt 100 Punkte, nach dem zweiten Hinweis 50, dazu 10 Punkte für jede richtige Antwort in Folge davor, höchstens 50. Nach jeder Antwort erfährst du noch etwas mehr über den Brauch. Du kannst 12 oder alle 24 Türchen spielen.",
    "adventdoors.setupNote": "Alle Bräuche sind echt. Es gibt mehr als 24, im nächsten Kalender stecken also neue.",
    "adventdoors.pick": "Welches Türchen öffnest du?",
    "adventdoors.door": "Türchen {n}", "adventdoors.opened": "Türchen {n}, offen: {country}",
    "adventdoors.where": "Wo macht man das?",
    "adventdoors.hint": "Zweiter Hinweis (halbe Punkte)", "adventdoors.hintPractice": "Zweiter Hinweis",
    "adventdoors.right": "Richtig: {country}!", "adventdoors.wrong": "Die Lösung ist {country}.",
    "adventdoors.next": "Zurück zum Kalender", "adventdoors.finish": "Ergebnis ansehen",
    "adventdoors.detail": "{n} von {total} Bräuchen zugeordnet, {score} Punkte.", "adventdoors.detailPractice": "{n} von {total} Bräuchen zugeordnet.",
  },
};

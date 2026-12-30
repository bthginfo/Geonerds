import type { Locale } from "@/lib/types";

export const ADVENT_DOORS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.advent-doors.name": "Winter Customs",
    "games.advent-doors.short": "Which winter custom belongs to which country?",
    "howto.advent-doors": "Pick any door in the calendar. Behind it you read about a real winter or Christmas custom, without the name of the country. Choose the right one out of four countries.\nHint: If you are stuck, take the second clue.\nPoints: 100 for a right answer, 50 after the second clue. Every right answer in a row adds 10, up to 50.\nDoors: You can play 12 or all 24.",
    "adventdoors.setupNote": "All customs are real. There are more than 24, so the next calendar holds new ones.",
    "adventdoors.pick": "Which door do you open?",
    "adventdoors.door": "Door {n}", "adventdoors.opened": "Door {n}, open: {country}",
    "adventdoors.where": "Where is this the custom?",
    "adventdoors.hint": "Second clue (half the points)", "adventdoors.hintPractice": "Second clue", "adventdoors.wrong": "It's {country}.",
    "adventdoors.next": "Back to the calendar", "adventdoors.finish": "See result", "adventdoors.detailPractice": "{n} of {total} customs placed.",
  },
  de: {
    "games.advent-doors.name": "Winterbräuche",
    "games.advent-doors.short": "Welcher Winterbrauch kommt aus welchem Land?",
    "howto.advent-doors": "Such dir ein Türchen im Kalender aus. Dahinter liest du von einem echten Winter- oder Weihnachtsbrauch, ohne den Namen des Landes. Wähle aus vier Ländern das richtige.\nHilfe: Wenn du nicht weiterweißt, hol dir den zweiten Hinweis.\nPunkte: 100 für eine richtige Antwort, 50 nach dem zweiten Hinweis. Jede richtige Antwort in Folge bringt 10 dazu, höchstens 50.\nTürchen: Du kannst 12 oder alle 24 spielen.",
    "adventdoors.setupNote": "Alle Bräuche sind echt. Es gibt mehr als 24, im nächsten Kalender stecken also neue.",
    "adventdoors.pick": "Welches Türchen öffnest du?",
    "adventdoors.door": "Türchen {n}", "adventdoors.opened": "Türchen {n}, offen: {country}",
    "adventdoors.where": "Wo macht man das?",
    "adventdoors.hint": "Zweiter Hinweis (halbe Punkte)", "adventdoors.hintPractice": "Zweiter Hinweis", "adventdoors.wrong": "Die Lösung ist {country}.",
    "adventdoors.next": "Zurück zum Kalender", "adventdoors.finish": "Ergebnis ansehen", "adventdoors.detailPractice": "{n} von {total} Bräuchen zugeordnet.",
  },
};

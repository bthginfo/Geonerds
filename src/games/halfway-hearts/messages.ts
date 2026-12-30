import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const HALFWAY_HEARTS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.halfway-hearts.name": "Halfway Hearts",
    "games.halfway-hearts.short": "Where exactly is halfway between two cities?",
    "howto.halfway-hearts": [
      "Two twin cities want to meet exactly halfway. Place your heart on the middle of their shortest way. Then two paper birds take off and show you where they really meet.",
      "Controls: Drag to turn the globe, pinch or scroll to zoom, tap to place the heart. On a keyboard use the arrows, + and -, and Enter.",
      "Points: Up to 100 per couple, less the further your heart is off. Within a tenth of the way it counts as right.",
      "Streak: Every further right answer in a row adds 10\u00a0points, up to 50.",
      "Levels: Easy marks both cities, medium only one, hard neither. The ways get longer, and hard has no borders.",
      "Last round: Sometimes a polar bear and a penguin would like to meet too.",
    ].join("\n"),
    "halfwayhearts.setupNote": "Long ways bend towards the poles: from Berlin to Los Angeles you fly over Greenland.",
  },
  de: {
    "games.halfway-hearts.name": "Herz in der Mitte",
    "games.halfway-hearts.short": "Wo liegt genau die Mitte zwischen zwei Städten?",
    "howto.halfway-hearts": [
      "Zwei Partnerstädte wollen sich genau in der Mitte treffen. Setz dein Herz auf die Mitte ihres kürzesten Wegs. Dann fliegen zwei Papiervögel los und zeigen dir, wo sie sich wirklich treffen.",
      "Steuerung: Ziehen dreht den Globus, zwei Finger oder das Mausrad zoomen, Tippen setzt das Herz. Mit der Tastatur: Pfeile, + und -, Enter.",
      "Punkte: Bis zu 100 pro Paar, je weiter dein Herz daneben liegt, desto weniger. Bis zu einem Zehntel des Wegs zählt es als richtig.",
      "Serie: Jede weitere richtige Antwort in Folge bringt 10\u00a0Punkte extra, höchstens 50.",
      "Stufen: Leicht zeigt beide Städte, Mittel nur eine, Schwer keine. Die Wege werden länger, und bei Schwer fehlen die Grenzen.",
      "Letzte Runde: Manchmal wollen sich auch ein Eisbär und ein Pinguin treffen.",
    ].join("\n"),
    "halfwayhearts.setupNote": "Lange Wege biegen sich zu den Polen hin: Von Berlin nach Los Angeles fliegst du über Grönland.",
  },
};

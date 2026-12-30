import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const JOURNEY_HOME_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.journey-home.name": "The Great Journey Home",
    "games.journey-home.short": "Get everyone home by train in time for dinner.",
    "howto.journey-home": "It’s Lunar New Year’s Eve in China and your train is full. Get everyone home before dinner at eight, and find the order of cities that wastes no time.\nControls: Tap a city and the train takes the fastest way there. Arrow keys and Enter work too.\nTime: Every gold dash is half an hour. These are the times of today’s fastest trains, rounded.\nPassengers: They get off by themselves, even if you only pass through their city. After eight they are late.\nPoints: 100 for each passenger home in time. Every one in a row adds 10, up to 50. A journey close to the best time brings up to 50 more for each passenger. All of it times the level.\nLevels: Easy shows all names and homes. Medium names only the big junctions, hard only cities you have been to. Asking a passenger the way costs half an hour.",
    "journeyhome.setupNote": "The nearest home is not always the best first stop. A small detour now can save hours later.",
  },
  de: {
    "games.journey-home.name": "Die große Heimreise",
    "games.journey-home.short": "Bring alle mit dem Zug pünktlich zum Neujahrsessen.",
    "howto.journey-home": "In China ist der Abend vor Neujahr und dein Zug ist voll. Bring alle vor dem Essen um 20\u00a0Uhr nach Hause und finde die Reihenfolge, die keine Zeit verschenkt.\nSteuerung: Tippe auf eine Stadt, und der Zug nimmt den schnellsten Weg dorthin. Pfeiltasten und Enter gehen auch.\nZeit: Jeder goldene Strich ist eine halbe Stunde. Es sind die Zeiten der schnellsten Züge von heute, gerundet.\nFahrgäste: Sie steigen von selbst aus, auch wenn du nur durch ihre Stadt fährst. Nach 20\u00a0Uhr kommen sie zu spät.\nPunkte: 100 für jeden Fahrgast, der pünktlich ist. Jeder in Folge bringt 10 dazu, höchstens 50. Liegt deine Zeit nahe an der besten, gibt es bis zu 50 extra pro Fahrgast. Alles mal Stufe.\nStufen: Leicht zeigt alle Namen und Ziele. Mittel nennt nur die großen Knotenpunkte, Schwer nur Städte, in denen du schon warst. Nach dem Weg fragen kostet eine halbe Stunde.",
    "journeyhome.setupNote": "Das nächste Ziel ist nicht immer das beste. Ein kleiner Umweg am Anfang kann später Stunden sparen.",
  },
};

import type { Locale } from "@/lib/types";

/** Only what other pages show as well. The words of the game itself are in texts.ts, so that they load with it. */
export const MIDSUMMER_SUN_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.midsummer-sun.name": "Midsummer Sun",
    "games.midsummer-sun.short": "How long is the day in Cairo? Pull the flower wreath.",
    "howto.midsummer-sun": "The flower wreath is a clock with 24 hours. Pull it open as wide as the day is long in a city on 21 June, from sunrise to sunset. Then the real day plays.\nControls: Pull the wreath, or use the arrow keys (5 minutes), Page keys (1 hour), Home and End. Enter when you’re done.\nPoints: Up to 100, the nearer the more. 50 extra within 5 minutes, plus points for your streak.\nExtras: Once you compare two cities, once you find the city that belongs to the wreath.\nLevels: Easy shows day and night on a globe, medium only the city, hard no globe at all and one city in December.\nRight: Up to 60 minutes off on easy, 45 on medium, 30 on hard.",
    "midsummersun.setupNote": "While the north has midsummer, the south has midwinter.",
  },
  de: {
    "games.midsummer-sun.name": "Mittsommersonne",
    "games.midsummer-sun.short": "Wie lang ist der Tag in Kairo? Zieh am Blumenkranz.",
    "howto.midsummer-sun": "Der Blumenkranz ist eine Uhr mit 24 Stunden. Zieh ihn so weit auf, wie der Tag am 21. Juni in einer Stadt dauert, von Sonnenaufgang bis Sonnenuntergang. Dann läuft der echte Tag.\nSteuerung: Am Kranz ziehen oder Pfeiltasten (5 Minuten), Bild auf und ab (1 Stunde), Pos1 und Ende. Mit Enter bist du fertig.\nPunkte: Bis zu 100, je näher, desto mehr. 50 extra auf 5 Minuten genau, dazu Punkte für deine Serie.\nExtras: Einmal vergleichst du zwei Städte, einmal suchst du die Stadt, die zum Kranz gehört.\nStufen: Leicht zeigt Tag und Nacht auf einer Weltkugel, mittel nur die Stadt, schwer gar keine Kugel und eine Stadt im Dezember.\nRichtig: Bis 60 Minuten daneben bei leicht, 45 bei mittel, 30 bei schwer.",
    "midsummersun.setupNote": "Wenn im Norden Mittsommer ist, ist im Süden tiefster Winter.",
  },
};

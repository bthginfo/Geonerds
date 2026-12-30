import type { Locale } from "@/lib/types";

export const SUNSET_LANTERNS_MESSAGES: Record<Locale, Record<string, string>> = {
  en: {
    "games.sunset-lanterns.name": "Lantern Light",
    "games.sunset-lanterns.short": "Where will the sun set next?",
    "howto.sunset-lanterns": "Sunset travels west around the Earth. Which city does it reach next? Pick the right one and you light a lantern there. After twelve cities the whole night is glowing.\nControls: Tap an answer or, where you can see it, the lantern itself. The number keys work too. You can turn and zoom the globe at any time.\nTime: The bright line is your clock. It creeps towards the right city. If it gets there before you answer, the question is missed. In practice it waits.\nPoints: 100 for a right answer. Every right answer in a row adds 10, up to 50. All of it times the level.\nLevels: On Easy the lanterns stand on the globe with their names. From Medium on you have to know where the cities are. On Hard they lie close together and there are no borders.\nSeason: From October to February the sun sets earlier in the north than in the south. From April to August it is the other way round.\nDate: Day and night are as they really are today, and so are the times. In a duel both of you play on the same date.",
    "sunsetlanterns.setupNote": "Rule of thumb: the further east, the earlier the sunset. If a city lies much further north or south, the season counts too.",
  },
  de: {
    "games.sunset-lanterns.name": "Laternenlicht",
    "games.sunset-lanterns.short": "Wo geht die Sonne als Nächstes unter?",
    "howto.sunset-lanterns": "Der Sonnenuntergang wandert nach Westen um die Erde. Welche Stadt erreicht er als Nächstes? Liegst du richtig, zündest du dort eine Laterne an. Nach zwölf Städten leuchtet die ganze Nacht.\nSteuern: Tippe auf eine Antwort oder, wo du sie siehst, auf die Laterne selbst. Auch die Zahlentasten gehen. Den Globus kannst du jederzeit drehen und zoomen.\nZeit: Die helle Linie ist deine Uhr. Sie kriecht auf die richtige Stadt zu. Ist sie vor deiner Antwort dort, zählt die Frage als verpasst. Beim Üben wartet sie.\nPunkte: 100 für eine richtige Antwort. Jede richtige Antwort in Folge bringt 10 dazu, höchstens 50. Alles mal Stufe.\nStufen: Auf Leicht stehen die Laternen mit Namen auf dem Globus. Ab Mittel musst du wissen, wo die Städte liegen. Auf Schwer liegen sie dicht beieinander, und Ländergrenzen fehlen.\nJahreszeit: Von Oktober bis Februar geht die Sonne im Norden früher unter als im Süden. Von April bis August ist es umgekehrt.\nDatum: Tag und Nacht sind so, wie sie heute wirklich sind, und die Uhrzeiten auch. Im Duell spielt ihr beide am selben Datum.",
    "sunsetlanterns.setupNote": "Faustregel: Je weiter im Osten, desto früher geht die Sonne unter. Liegt eine Stadt viel weiter nördlich oder südlich, zählt auch die Jahreszeit.",
  },
};

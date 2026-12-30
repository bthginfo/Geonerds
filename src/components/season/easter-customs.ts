import type { Locale } from "@/lib/types";

export interface EasterCustom {
  /** Days from Easter Sunday: -7 is Palm Sunday, 1 is Easter Monday. */
  day: number;
  /** The right country and two others, by their three-letter code. */
  country: string;
  others: [string, string];
  ask: Record<Locale, string>;
  tell: Record<Locale, string>;
}

/** One custom for every day of the Easter theme, on the day it belongs to where it has one. */
export const EASTER_CUSTOMS: EasterCustom[] = [
  {
    day: -8, country: "GTM", others: ["HRV", "KEN"],
    ask: { de: "Wo legt man vor den Osterprozessionen Teppiche aus gefärbtem Sägemehl auf die Straße?", en: "Where are carpets of dyed sawdust laid in the streets for the Easter processions?" },
    tell: { de: "Berühmt dafür ist die Stadt Antigua Guatemala. Die Arbeit einer ganzen Nacht hält nur, bis die Prozession darüberzieht.", en: "The town of Antigua Guatemala is famous for it. A whole night's work lasts only until the procession walks across." },
  },
  {
    day: -7, country: "FIN", others: ["IRL", "HUN"],
    ask: { de: "Wo ziehen Kinder am Palmsonntag als Hexen verkleidet von Tür zu Tür?", en: "Where do children go from door to door dressed as witches on Palm Sunday?" },
    tell: { de: "Sie segnen die Nachbarn mit geschmückten Weidenzweigen und einem Reim. Dafür bekommen sie Süßes.", en: "They bless the neighbours with decorated willow twigs and a rhyme, and get sweets in return." },
  },
  {
    day: -6, country: "DNK", others: ["AUT", "PRT"],
    ask: { de: "Wo verschickt man vor Ostern geheimnisvolle Scherenschnitt-Briefe ohne Absender?", en: "Where do people send mysterious paper-cut letters without a name before Easter?" },
    tell: { de: "Statt des Namens stehen im Gækkebrev nur Punkte, einer je Buchstabe. Wer den Absender nicht errät, schuldet ihm ein Osterei.", en: "Instead of the name a gækkebrev only has dots, one for each letter. Guess wrong, and you owe the sender an Easter egg." },
  },
  {
    day: -5, country: "AUS", others: ["ZAF", "CAN"],
    ask: { de: "Wo gibt es zu Ostern neben Schokohasen auch Kaninchennasenbeutler aus Schokolade?", en: "Where do chocolate bilbies compete with chocolate bunnies at Easter?" },
    tell: { de: "Kaninchen sind dort eine eingeschleppte Plage. Seit 1991 wirbt deshalb der gefährdete, langohrige Bilby für die heimischen Tiere.", en: "Rabbits are an introduced pest there. So since 1991 the threatened, long-eared bilby has stood up for native animals." },
  },
  {
    day: -4, country: "NOR", others: ["GRC", "BEL"],
    ask: { de: "Wo liest man an Ostern Krimis, sogar auf der Milchtüte?", en: "Where is Easter the season for crime stories, even on milk cartons?" },
    tell: { de: "Påskekrim heißt der Brauch. Er geht auf eine Buchwerbung von 1923 zurück.", en: "The custom is called påskekrim. It goes back to an advertisement for a book in 1923." },
  },
  {
    day: -3, country: "FRA", others: ["SWE", "POL"],
    ask: { de: "Wo bringen der Sage nach fliegende Kirchenglocken die Ostereier?", en: "Where do flying church bells bring the Easter eggs, as the story goes?" },
    tell: { de: "Vor Ostern schweigen die Glocken. Kindern erzählt man, sie seien nach Rom geflogen und kämen mit Schokolade zurück.", en: "The bells fall silent before Easter. Children are told they have flown to Rome and will come back with chocolate." },
  },
  {
    day: -2, country: "ESP", others: ["IRL", "ROU"],
    ask: { de: "Wo schlagen am Karfreitag Punkt zwölf Uhr Tausende Trommeln auf einmal los?", en: "Where do thousands of drums break the silence at noon on Good Friday?" },
    tell: { de: "In Calanda in Aragonien heißt der Moment Rompida de la Hora. Die Trommeln stehen für das Erdbeben beim Tod Jesu.", en: "In Calanda in Aragon the moment is called Rompida de la Hora. The drums stand for the earthquake at the death of Christ." },
  },
  {
    day: -1, country: "GRC", others: ["TUR", "MEX"],
    ask: { de: "Wo fliegen am Karsamstag Tonkrüge voller Wasser von den Balkonen?", en: "Where are clay jugs full of water thrown from the balconies on Holy Saturday?" },
    tell: { de: "Das macht man auf der Insel Korfu. Gefeiert wird dort nach dem orthodoxen Kalender, oft später als bei uns.", en: "It happens on the island of Corfu. Easter follows the Orthodox calendar there, often later than in the West." },
  },
  {
    day: 0, country: "ITA", others: ["ESP", "CHE"],
    ask: { de: "Wo zündet am Ostersonntag eine künstliche Taube einen Wagen voller Feuerwerk?", en: "Where does a mechanical dove set off a cart full of fireworks on Easter Sunday?" },
    tell: { de: "Der Scoppio del Carro steigt vor dem Dom von Florenz. Die Taube saust während der Messe an einem Draht aus der Kirche.", en: "The Scoppio del Carro takes place outside Florence Cathedral. The dove shoots out of the church along a wire during Mass." },
  },
  {
    day: 1, country: "POL", others: ["NLD", "PRT"],
    ask: { de: "Wo liefern sich die Leute am Ostermontag Wasserschlachten?", en: "Where do people have water fights on Easter Monday?" },
    tell: { de: "Śmigus-dyngus heißt der nasse Montag. Früher bespritzten die Burschen die Mädchen, heute trifft es alle.", en: "The wet Monday is called Śmigus-dyngus. Boys used to splash the girls, today nobody stays dry." },
  },
];

/** The custom of the day. Outside the Easter days, in the preview, they take turns. */
export function customOf(days: number, date: Date): EasterCustom {
  return EASTER_CUSTOMS.find((custom) => custom.day + days === 0) ?? EASTER_CUSTOMS[date.getDate() % EASTER_CUSTOMS.length];
}

import type { SunsetCity } from "./cities";
import type { Why } from "./why";

interface Names { name: (city: SunsetCity) => string; time: (ms: number) => string; month: string }

const hours = (minutes: number) => ({ h: Math.floor(minutes / 60), m: minutes % 60 });

/** Every word of the game besides its name and rules, loaded with the game only. */
export const TEXTS = {
  en: {
    ask: "Where will the sun set next?",
    duel: (date: string) => `Imagine it is ${date}.`,
    tap: "Tap a lantern or its name.",
    moves: "The bright line is moving west.",
    waits: "Take your time, the line waits for you.",
    globe: "Globe with day and night. The sunset line moves west. Drag to turn it, use the answers to choose a city.",
    late: "Too late",
    close: "So close",
    at: (time: string) => `at ${time} local time`,
    sets: (time: string) => `Sunset at ${time} local time.`,
    later: (minutes: number) => {
      const { h, m } = hours(minutes);
      return minutes < 1 ? "moments later" : h === 0 ? `${m} min later` : m === 0 ? `${h} h later` : `${h} h ${m} min later`;
    },
    why: (why: Why, { name, time, month }: Names): string => {
      switch (why.kind) {
        case "west": {
          const { h, m } = hours(why.minutes), long = [h && `${h} ${h === 1 ? "hour" : "hours"}`, m && `${m} ${m === 1 ? "minute" : "minutes"}`].filter(Boolean).join(" and ");
          return `${name(why.other)} lies further west. The sun sets there ${long || "moments"} later.`;
        }
        case "latitude": {
          const rule = `in ${month} the sun sets later the further ${why.later} you go.`;
          return why.side === "east" ? `${name(why.other)} lies further east, but ${rule}` : `${name(why.other)} lies on almost the same meridian, but ${rule}`;
        }
        case "season": {
          const date = why.month === 6 ? "21 June" : "21 December";
          return why.later ? `On ${date} the sun does not set here until ${time(why.at)}.` : `On ${date} the sun sets here as early as ${time(why.at)}.`;
        }
        case "equator": return "This close to the equator, sunset shifts by less than an hour over the whole year.";
      }
    },
    allLanterns: "See all the lanterns",
    finale: (n: number) => `${n} lanterns are glowing`,
    own: (n: number, all: boolean) => (all ? `You lit ${n} of them and did not miss a single one.` : n === 0 ? "Next time one of them will be yours." : n === 1 ? "You lit one of them." : `You lit ${n} of them.`),
    result: "See result",
  },
  de: {
    ask: "Wo geht die Sonne als Nächstes unter?",
    duel: (date: string) => `Stell dir vor, es ist der ${date}.`,
    tap: "Tippe auf eine Laterne oder ihren Namen.",
    moves: "Die helle Linie wandert nach Westen.",
    waits: "Lass dir Zeit, die Linie wartet auf dich.",
    globe: "Globus mit Tag und Nacht. Die Linie des Sonnenuntergangs wandert nach Westen. Du kannst ihn drehen und mit den Antworten eine Stadt wählen.",
    late: "Zu spät",
    close: "Knapp daneben",
    at: (time: string) => `um ${time} Uhr Ortszeit`,
    sets: (time: string) => `Sonnenuntergang um ${time} Uhr Ortszeit.`,
    later: (minutes: number) => {
      const { h, m } = hours(minutes);
      return minutes < 1 ? "kurz danach" : h === 0 ? `${m} Min. später` : m === 0 ? `${h} Std. später` : `${h} Std. ${m} Min. später`;
    },
    why: (why: Why, { name, time, month }: Names): string => {
      switch (why.kind) {
        case "west": {
          const { h, m } = hours(why.minutes), long = [h && `${h} ${h === 1 ? "Stunde" : "Stunden"}`, m && `${m} ${m === 1 ? "Minute" : "Minuten"}`].filter(Boolean).join(" und ");
          return `${name(why.other)} liegt weiter westlich. Dort geht die Sonne ${long ? `${long} später` : "kurz danach"} unter.`;
        }
        case "latitude": {
          const rule = `im ${month} geht die Sonne umso später unter, je weiter ${why.later === "north" ? "nördlich" : "südlich"} man ist.`;
          return why.side === "east" ? `${name(why.other)} liegt zwar weiter östlich, aber ${rule}` : `${name(why.other)} liegt fast auf demselben Längengrad, aber ${rule}`;
        }
        case "season": {
          const date = why.month === 6 ? "21. Juni" : "21. Dezember";
          return `Am ${date} geht die Sonne hier ${why.later ? "erst" : "schon"} um ${time(why.at)} Uhr unter.`;
        }
        case "equator": return "So nah am Äquator verschiebt sich der Sonnenuntergang im ganzen Jahr um weniger als eine Stunde.";
      }
    },
    allLanterns: "Alle Laternen ansehen",
    finale: (n: number) => `${n} Laternen leuchten`,
    own: (n: number, all: boolean) => (all ? `${n} davon hast du angezündet und keine einzige verpasst.` : n === 0 ? "Beim nächsten Mal ist eine von dir dabei." : n === 1 ? "Eine davon hast du angezündet." : `${n} davon hast du angezündet.`),
    result: "Zum Ergebnis",
  },
};

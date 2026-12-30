import { partsOf } from "./dial";
import type { SolsticeDay } from "./sun";

/** All words of the game itself; name, rules and tip are in messages.ts. \u00a0 keeps a day and its month on one line. */

const two = (value: number) => String(value).padStart(2, "0");
/** 17 h 05 min; the same in both languages. */
const clock = (minutes: number) => { const time = partsOf(minutes); return `${time.hours} h ${two(time.minutes)} min`; };
/** A difference: 25 min, 2 h, 1 h 10 min. */
const span = (minutes: number) => { const time = partsOf(minutes); return time.hours === 0 ? `${time.minutes} min` : time.minutes === 0 ? `${time.hours} h` : `${time.hours} h ${two(time.minutes)} min`; };

export const TEXTS = {
  en: {
    /** The name in the bar above the game, with places where it may break when points and streak need the room. */
    bar: "Midsummer Sun",
    ask: { june: "How long is the day on 21\u00a0June?", december: "How long is the day on 21\u00a0December?" } satisfies Record<SolsticeDay, string>,
    date: { june: "21\u00a0June", december: "21\u00a0December" } satisfies Record<SolsticeDay, string>,
    month: { june: "June", december: "December" } satisfies Record<SolsticeDay, string>,
    clock,
    askDuel: "Where is the day longer on 21\u00a0June?",
    askFind: "Where is the day this long on 21\u00a0June?",
    drag: "Pull the wreath",
    done: "Done",
    less: "5 minutes less",
    more: "5 minutes more",
    slider: (where: string) => `Length of the day ${where}`,
    spoken: (minutes: number) => { const time = partsOf(minutes); return `${time.hours} ${time.hours === 1 ? "hour" : "hours"} ${time.minutes} ${time.minutes === 1 ? "minute" : "minutes"}`; },
    shows: (minutes: number) => `The wreath shows ${TEXTS.en.spoken(minutes)} of daylight`,
    split: (a: string, b: string) => `A wreath split in two: ${a} on the left, ${b} on the right`,
    exact: "Within 5 minutes!", minute: "Right to the minute!", close: "So close!", good: "Good guess!", short: "Too short", long: "Too long",
    answer: (minutes: number) => (minutes <= 0 ? "0 h, the sun doesn’t rise" : minutes >= 1440 ? "24 h, the sun doesn’t set" : clock(minutes)),
    guess: (minutes: number, off: number) => `Your answer: ${clock(minutes)}${TEXTS.en.apart(off)}`,
    /** Below zero: the guess was too short. */
    apart: (off: number) => (off === 0 ? "" : `, ${span(Math.abs(off))} ${off < 0 ? "too short" : "too long"}`),
    longer: (city: string, minutes: number) => `${city}, ${span(minutes)} longer`,
    north: (a: string, b: string) => `${a} lies further north than ${b}.`,
    winter: (june: number, north: boolean) => (north ? `This is the shortest day here. In June it lasts ${clock(june)}.` : `December is summer here. In June the day lasts only ${clock(june)}.`),
    globe: (city: string, light: boolean) => (light ? `Globe with day and night: how much of its circle ${city} spends in the light` : `Globe with ${city}`),
  },
  de: {
    bar: "Mittsommer\u00adsonne",
    ask: { june: "Wie lang ist der Tag am 21.\u00a0Juni?", december: "Wie lang ist der Tag am 21.\u00a0Dezember?" } satisfies Record<SolsticeDay, string>,
    date: { june: "21.\u00a0Juni", december: "21.\u00a0Dezember" } satisfies Record<SolsticeDay, string>,
    month: { june: "Juni", december: "Dezember" } satisfies Record<SolsticeDay, string>,
    clock,
    askDuel: "Wo ist der Tag am 21.\u00a0Juni länger?",
    askFind: "Wo ist der Tag am 21.\u00a0Juni so lang?",
    drag: "Zieh am Kranz",
    done: "Fertig",
    less: "5 Minuten weniger",
    more: "5 Minuten mehr",
    slider: (where: string) => `Länge des Tages ${where}`,
    spoken: (minutes: number) => { const time = partsOf(minutes); return `${time.hours} ${time.hours === 1 ? "Stunde" : "Stunden"} ${time.minutes} ${time.minutes === 1 ? "Minute" : "Minuten"}`; },
    shows: (minutes: number) => `Der Kranz zeigt ${TEXTS.de.spoken(minutes)} Tageslicht`,
    split: (a: string, b: string) => `Ein geteilter Kranz: links ${a}, rechts ${b}`,
    exact: "Auf 5 Minuten genau!", minute: "Auf die Minute genau!", close: "Ganz nah dran!", good: "Gut geschätzt!", short: "Zu kurz geschätzt", long: "Zu lang geschätzt",
    answer: (minutes: number) => (minutes <= 0 ? "0 h, die Sonne geht nicht auf" : minutes >= 1440 ? "24 h, die Sonne geht nicht unter" : clock(minutes)),
    guess: (minutes: number, off: number) => `Deine Antwort: ${clock(minutes)}${TEXTS.de.apart(off)}`,
    apart: (off: number) => (off === 0 ? "" : `, ${span(Math.abs(off))} ${off < 0 ? "zu wenig" : "zu viel"}`),
    longer: (city: string, minutes: number) => `${city}, ${span(minutes)} länger`,
    north: (a: string, b: string) => `${a} liegt weiter nördlich als ${b}.`,
    winter: (june: number, north: boolean) => (north ? `Das ist hier der kürzeste Tag. Im Juni dauert er ${clock(june)}.` : `Im Dezember ist hier Sommer. Im Juni dauert der Tag nur ${clock(june)}.`),
    globe: (city: string, light: boolean) => (light ? `Weltkugel mit Tag und Nacht: wie viel seines Kreises ${city} im Licht zurücklegt` : `Weltkugel mit ${city}`),
  },
};

import type { Locale } from "@/lib/types";
import { formsOf, seaName } from "./grammar";
import { LAKES, LANDS, LINES, SEAS, TITLES, capitalName, placeName } from "./names";
import type { Code } from "./pages";
import type { Thing } from "./touch";

/** The map data draw French Guiana as a part of France. */
const overseas = (code: Code, page: string) => code === "FRA" && (page === "southamerica" || page === "caribbean");

/** What the player learns from tapping something that is as it should be. */
export function tell(thing: Pick<Thing, "kind" | "code"> | null, page: string, locale: Locale): string {
  const en = locale === "en", { kind, code } = thing ?? { kind: "water", code: "" }, start = en ? "Right: " : "Stimmt: ";
  switch (kind) {
    case "land": {
      if (overseas(code, page)) return en ? `Right: this is ${LANDS["French Guiana"].en}, a part of France.` : `Stimmt: Das ist ${LANDS["French Guiana"].de}, ein Teil von Frankreich.`;
      const { nom, many } = formsOf(code, locale);
      return start + (en ? `this is ${nom}.` : `Das ${many ? "sind" : "ist"} ${nom}.`);
    }
    case "capital": return start + (en ? `${capitalName(code, locale)} is the capital ${formsOf(code, locale).of}.` : `${capitalName(code, locale)} ist die Hauptstadt ${formsOf(code, locale).of}.`);
    case "flag": return start + (en ? `this is the flag ${formsOf(code, locale).of}.` : `Das ist die Flagge ${formsOf(code, locale).of}.`);
    case "sea": return start + (en ? `this is ${seaName(code, locale)}.` : `Das ist ${seaName(code, locale)}.`);
    case "line": return start + (en ? `this is ${LINES[code as "equator"].say.en}.` : `Das ist ${LINES[code as "equator"].say.de}.`);
    case "lake": return start + (en ? `this is ${LAKES[code].en}.` : `Das ist ${LAKES[code].de}.`);
    case "compass": return start + (en ? "north is at the top." : "Norden ist oben.");
    case "title": return start + (en ? `this page shows ${(TITLES[page].shows ?? TITLES[page].name).en}.` : `Diese Seite zeigt ${(TITLES[page].shows ?? TITLES[page].name).de}.`);
    default: return start + (en ? "there is only water here." : "Hier ist nur Wasser.");
  }
}

/** The bare name of a thing, for the list of answers at the end. */
export function nameThing({ kind, code }: Pick<Thing, "kind" | "code">, page: string, locale: Locale): string {
  const en = locale === "en";
  switch (kind) {
    case "land": return overseas(code, page) ? LANDS["French Guiana"][locale] : placeName(code, locale);
    case "capital": return capitalName(code, locale);
    case "flag": return en ? `the flag ${formsOf(code, locale).of}` : `Flagge ${formsOf(code, locale).of}`;
    case "sea": return SEAS[code].print[locale].replace(/-\n/g, "").replace("\n", " ");
    case "line": return LINES[code as "equator"].name[locale];
    case "lake": return LAKES[code][locale].replace(/^(der|das|the) /, "");
    case "compass": return en ? "Compass" : "Windrose";
    case "title": return en ? "Heading" : "Überschrift";
    default: return en ? "Water" : "Wasser";
  }
}

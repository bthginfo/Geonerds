import { countryName, getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";

/** Names as they stand in a sentence. Keys are those of the atlas: country codes, or names in the map file. */

/** German names with an article; a star marks those that take a plural verb. */
const GERMAN: Record<string, string> = {
  IRQ: "der Irak", IRN: "der Iran", YEM: "der Jemen", LBN: "der Libanon", SDN: "der Sudan", SSD: "der Südsudan", TCD: "der Tschad", COG: "die Republik Kongo", COD: "die DR Kongo",
  CHE: "die Schweiz", TUR: "die Türkei", UKR: "die Ukraine", SVK: "die Slowakei", MNG: "die Mongolei", DOM: "die Dominikanische Republik", CAF: "die Zentralafrikanische Republik", VAT: "die Vatikanstadt", GBR: "das Vereinigte Königreich",
  USA: "*die Vereinigten Staaten", NLD: "*die Niederlande", PHL: "*die Philippinen", ARE: "*die Vereinigten Arabischen Emirate", MDV: "*die Malediven", SYC: "*die Seychellen", BHS: "*die Bahamas", COM: "*die Komoren", SLB: "*die Salomonen", MHL: "*die Marshallinseln",
};

const ENGLISH: Record<string, string> = {
  USA: "the United States", GBR: "the United Kingdom", NLD: "the Netherlands", PHL: "the Philippines", ARE: "the United Arab Emirates", MDV: "the Maldives", SYC: "the Seychelles", BHS: "the Bahamas", COM: "the Comoros", SLB: "the Solomon Islands", MHL: "the Marshall Islands",
  DOM: "the Dominican Republic", CAF: "the Central African Republic", COD: "the DR Congo", COG: "the Republic of the Congo", GMB: "the Gambia",
};

/** Land the map file draws on its own, but that is no country in this app: English, German. */
const OTHERS: Record<string, [string, string]> = {
  "N. Mariana Is.": ["the Northern Mariana Islands", "*die Nördlichen Marianen"],
  "U.S. Virgin Is.": ["the US Virgin Islands", "*die Amerikanischen Jungferninseln"],
  Guam: ["Guam", "Guam"],
  "American Samoa": ["American Samoa", "Amerikanisch-Samoa"],
  "Puerto Rico": ["Puerto Rico", "Puerto Rico"],
  "S. Geo. and the Is.": ["South Georgia", "Südgeorgien"],
  "Br. Indian Ocean Ter.": ["the Chagos Islands", "der Chagos-Archipel"],
  "Saint Helena": ["Saint Helena", "St. Helena"],
  "Pitcairn Is.": ["the Pitcairn Islands", "*die Pitcairninseln"],
  Anguilla: ["Anguilla", "Anguilla"],
  "Falkland Is.": ["the Falkland Islands", "*die Falklandinseln"],
  "Cayman Is.": ["the Cayman Islands", "*die Kaimaninseln"],
  Bermuda: ["Bermuda", "Bermuda"],
  "British Virgin Is.": ["the British Virgin Islands", "*die Britischen Jungferninseln"],
  "Turks and Caicos Is.": ["the Turks and Caicos Islands", "*die Turks- und Caicosinseln"],
  Montserrat: ["Montserrat", "Montserrat"],
  Jersey: ["Jersey", "Jersey"],
  Guernsey: ["Guernsey", "Guernsey"],
  "Isle of Man": ["the Isle of Man", "die Insel Man"],
  Niue: ["Niue", "Niue"],
  "Cook Is.": ["the Cook Islands", "*die Cookinseln"],
  Aruba: ["Aruba", "Aruba"],
  "Curaçao": ["Curaçao", "Curaçao"],
  "W. Sahara": ["Western Sahara", "die Westsahara"],
  Kosovo: ["Kosovo", "der Kosovo"],
  "St. Pierre and Miquelon": ["Saint Pierre and Miquelon", "St. Pierre und Miquelon"],
  "Wallis and Futuna Is.": ["Wallis and Futuna", "Wallis und Futuna"],
  "St-Martin": ["Saint Martin", "St. Martin"],
  "Sint Maarten": ["Sint Maarten", "Sint Maarten"],
  "St-Barthélemy": ["Saint Barthélemy", "St. Barthélemy"],
  "Fr. Polynesia": ["French Polynesia", "Französisch-Polynesien"],
  "New Caledonia": ["New Caledonia", "Neukaledonien"],
  "Fr. S. Antarctic Lands": ["the French Southern Lands", "*die Französischen Südgebiete"],
  "Åland": ["Åland", "Åland"],
  Greenland: ["Greenland", "Grönland"],
  "Faeroe Is.": ["the Faroe Islands", "*die Färöer"],
  Macao: ["Macau", "Macau"],
  "Hong Kong": ["Hong Kong", "Hongkong"],
  "Indian Ocean Ter.": ["Australia’s islands in the Indian Ocean", "*Australiens Inseln im Indischen Ozean"],
  "Heard I. and McDonald Is.": ["Heard Island", "die Insel Heard"],
  "Norfolk Island": ["Norfolk Island", "die Norfolkinsel"],
  "Siachen Glacier": ["the Siachen Glacier", "der Siachen-Gletscher"],
  Antarctica: ["Antarctica", "die Antarktis"],
};

/** The data calls both of them Congo, or adds what they are in brackets. */
const BY_PHRASE = new Set(["COD", "COG"]);

export interface Name {
  /** On its own, for a label. */
  label: string;
  /** In a sentence, with its article. */
  phrase: string;
  /** The same at the start of a sentence. */
  opening: string;
  /** Takes "sind" and "liegen" in German. */
  many: boolean;
}

export function nameOf(key: string, locale: Locale): Name {
  const country = getCountryByCca3(key), other = OTHERS[key], plain = country ? countryName(country, locale) : "";
  const raw = (locale === "de" ? (country ? GERMAN[key] : other?.[1]) : country ? ENGLISH[key] : other?.[0]) ?? (plain || key);
  const many = raw.startsWith("*"), phrase = many ? raw.slice(1) : raw;
  // Adjectives change with the article, so labels keep the name of the data where there is one.
  const label = (BY_PHRASE.has(key) ? "" : plain) || phrase.replace(/^(the|der|die|das) /, "").replace(/^(\p{L}+e)n (?=\p{Lu})/u, "$1 ");
  return { label, phrase, opening: phrase[0].toUpperCase() + phrase.slice(1), many };
}

const BREAKS: Record<string, string> = { Zentralafrikanische: "Zentral\u00adafrikanische", Dominikanische: "Domini\u00adkanische", "Äquatorialguinea": "Äquatorial\u00adguinea", Marshallinseln: "Marshall\u00adinseln" };

/** A name for a narrow label. Very long words may break. `across` is the length of the longer line when it stands in two. */
export function inTwoLines(label: string): { text: string; across: number } {
  const words = label.split(" ");
  let across = label.length;
  for (let i = 1; i < words.length; i++) across = Math.min(across, Math.max(words.slice(0, i).join(" ").length, words.slice(i).join(" ").length));
  return { text: words.map((word) => BREAKS[word] ?? word).join(" "), across };
}

/** For tests: every key of the map file that needs a name here. */
export const isNamed = (key: string) => Boolean(getCountryByCca3(key) ?? OTHERS[key]);

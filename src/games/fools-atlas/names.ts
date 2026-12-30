import { capitalLabel } from "@/games/aliases";
import { countryName, getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { ISLANDS } from "./islands";
import type { Code, LineId, Spot } from "./pages";

type Words = Record<Locale, string>;

/** Names as they stand on the map: broken into two lines or shortened where the full one is too long. */
const PRINTED: Record<Code, Partial<Words>> = {
  GBR: { en: "United\nKingdom", de: "Vereinigtes\nKönigreich" },
  USA: { en: "United\nStates", de: "Vereinigte\nStaaten" },
  ARE: { en: "UAE", de: "VAE" },
  DOM: { en: "Dom. Rep.", de: "Dom. Rep." },
  PNG: { en: "Papua New\nGuinea", de: "Papua-\nNeuguinea" },
  NZL: { en: "New\nZealand", de: "Neu-\nseeland" },
  SLB: { en: "Solomon\nIslands", de: "Salomonen" },
  SAU: { en: "Saudi\nArabia", de: "Saudi-\nArabien" },
  ZAF: { en: "South\nAfrica" },
  CIV: { en: "Ivory\nCoast", de: "Côte\nd’Ivoire" },
  BFA: { en: "Burkina\nFaso", de: "Burkina\nFaso" },
  CRI: { en: "Costa\nRica", de: "Costa\nRica" },
  LKA: { en: "Sri\nLanka", de: "Sri\nLanka" },
  SSD: { en: "South\nSudan", de: "Süd-\nsudan" },
};

export function placeName(code: Code, locale: Locale): string {
  const country = getCountryByCca3(code);
  return country ? countryName(country, locale).replace("'", "’") : (LANDS[code]?.[locale] ?? code);
}

export const printedName = (code: Code, locale: Locale): string[] => (PRINTED[code]?.[locale] ?? placeName(code, locale)).split("\n");
export const islandName = (id: string, locale: Locale): string[] => ISLANDS[id].name[locale].split(" ");

export function capitalName(code: Code, locale: Locale): string {
  const country = getCountryByCca3(code);
  return country ? capitalLabel(country, locale).replace("'", "’") : "";
}

/** Land on the maps that is no country of its own in the game's list, by its name in the map data. */
export const LANDS: Record<string, Words> = {
  Greenland: { en: "Greenland", de: "Grönland" }, Kosovo: { en: "Kosovo", de: "Kosovo" }, "Puerto Rico": { en: "Puerto Rico", de: "Puerto Rico" }, "W. Sahara": { en: "Western Sahara", de: "Westsahara" },
  "New Caledonia": { en: "New Caledonia", de: "Neukaledonien" }, "Falkland Is.": { en: "Falkland Islands", de: "Falklandinseln" }, "Faeroe Is.": { en: "Faroe Islands", de: "Färöer" }, "Åland": { en: "Åland Islands", de: "Ålandinseln" },
  "Isle of Man": { en: "Isle of Man", de: "Isle of Man" }, "Hong Kong": { en: "Hong Kong", de: "Hongkong" }, Antarctica: { en: "Antarctica", de: "Antarktis" }, "S. Geo. and the Is.": { en: "South Georgia", de: "Südgeorgien" },
  "Curaçao": { en: "Curaçao", de: "Curaçao" }, "U.S. Virgin Is.": { en: "US Virgin Islands", de: "Jungferninseln" }, "Cayman Is.": { en: "Cayman Islands", de: "Kaimaninseln" }, "Turks and Caicos Is.": { en: "Turks and Caicos Islands", de: "Turks- und Caicosinseln" },
  "Siachen Glacier": { en: "Siachen Glacier", de: "Siachen-Gletscher" }, "French Guiana": { en: "French Guiana", de: "Französisch-Guayana" },
};

export interface Sea {
  /** As printed; \n breaks the line. */
  print: Words;
  /** In a sentence. */
  say: Words;
}

const sea = (print: Words, en: string, de: string): Sea => ({ print, say: { en, de } });

export const SEAS: Record<string, Sea> = {
  atlantic: sea({ en: "Atlantic\nOcean", de: "Atlantik" }, "the Atlantic Ocean", "der Atlantik"),
  pacific: sea({ en: "Pacific\nOcean", de: "Pazifik" }, "the Pacific Ocean", "der Pazifik"),
  indian: sea({ en: "Indian\nOcean", de: "Indischer\nOzean" }, "the Indian Ocean", "der Indische Ozean"),
  north: sea({ en: "North Sea", de: "Nordsee" }, "the North Sea", "die Nordsee"),
  baltic: sea({ en: "Baltic\nSea", de: "Ostsee" }, "the Baltic Sea", "die Ostsee"),
  med: sea({ en: "Mediterranean\nSea", de: "Mittelmeer" }, "the Mediterranean Sea", "das Mittelmeer"),
  norwegian: sea({ en: "Norwegian\nSea", de: "Europäisches\nNordmeer" }, "the Norwegian Sea", "das Europäische Nordmeer"),
  tyrrhenian: sea({ en: "Tyrrhenian\nSea", de: "Tyrrhenisches\nMeer" }, "the Tyrrhenian Sea", "das Tyrrhenische Meer"),
  ionian: sea({ en: "Ionian\nSea", de: "Ionisches\nMeer" }, "the Ionian Sea", "das Ionische Meer"),
  guinea: sea({ en: "Gulf of Guinea", de: "Golf von Guinea" }, "the Gulf of Guinea", "der Golf von Guinea"),
  aden: sea({ en: "Gulf of Aden", de: "Golf von Aden" }, "the Gulf of Aden", "der Golf von Aden"),
  red: sea({ en: "Red\nSea", de: "Rotes\nMeer" }, "the Red Sea", "das Rote Meer"),
  arabian: sea({ en: "Arabian\nSea", de: "Arabisches\nMeer" }, "the Arabian Sea", "das Arabische Meer"),
  caspian: sea({ en: "Caspian\nSea", de: "Kaspisches\nMeer" }, "the Caspian Sea", "das Kaspische Meer"),
  bengal: sea({ en: "Bay of\nBengal", de: "Golf von\nBengalen" }, "the Bay of Bengal", "der Golf von Bengalen"),
  java: sea({ en: "Java Sea", de: "Javasee" }, "the Java Sea", "die Javasee"),
  celebes: sea({ en: "Celebes\nSea", de: "Celebessee" }, "the Celebes Sea", "die Celebessee"),
  coral: sea({ en: "Coral\nSea", de: "Korallen-\nmeer" }, "the Coral Sea", "das Korallenmeer"),
  tasman: sea({ en: "Tasman\nSea", de: "Tasman-\nsee" }, "the Tasman Sea", "die Tasmansee"),
  caribbean: sea({ en: "Caribbean Sea", de: "Karibisches Meer" }, "the Caribbean Sea", "das Karibische Meer"),
  hudson: sea({ en: "Hudson\nBay", de: "Hudson\nBay" }, "Hudson Bay", "die Hudson Bay"),
  labrador: sea({ en: "Labrador\nSea", de: "Labrador-\nsee" }, "the Labrador Sea", "die Labradorsee"),
  greenland: sea({ en: "Greenland\nSea", de: "Grönlandsee" }, "the Greenland Sea", "die Grönlandsee"),
};

/** Lakes that are drawn, for somebody who taps one. */
export const LAKES: Record<string, Words> = {
  superior: { en: "Lake Superior", de: "der Obere See" }, michigan: { en: "Lake Michigan", de: "der Michigansee" }, huron: { en: "Lake Huron", de: "der Huronsee" }, erie: { en: "Lake Erie", de: "der Eriesee" }, ontario: { en: "Lake Ontario", de: "der Ontariosee" },
  winnipeg: { en: "Lake Winnipeg", de: "der Winnipegsee" }, greatbear: { en: "Great Bear Lake", de: "der Große Bärensee" }, greatslave: { en: "Great Slave Lake", de: "der Große Sklavensee" }, nicaragua: { en: "Lake Nicaragua", de: "der Nicaraguasee" },
  titicaca: { en: "Lake Titicaca", de: "der Titicacasee" }, victoria: { en: "Lake Victoria", de: "der Victoriasee" }, tanganyika: { en: "Lake Tanganyika", de: "der Tanganjikasee" }, malawi: { en: "Lake Malawi", de: "der Malawisee" }, turkana: { en: "Lake Turkana", de: "der Turkanasee" },
  albert: { en: "Lake Albert", de: "der Albertsee" }, volta: { en: "Lake Volta", de: "der Volta-Stausee" }, tana: { en: "Lake Tana", de: "der Tanasee" }, mweru: { en: "Lake Mweru", de: "der Mwerusee" }, kivu: { en: "Lake Kivu", de: "der Kiwusee" }, edward: { en: "Lake Edward", de: "der Eduardsee" },
  kariba: { en: "Lake Kariba", de: "der Kariba-Stausee" }, nasser: { en: "Lake Nasser", de: "der Nassersee" }, vanern: { en: "Vänern", de: "der Vänern" }, vattern: { en: "Vättern", de: "der Vättern" }, ladoga: { en: "Lake Ladoga", de: "der Ladogasee" }, onega: { en: "Lake Onega", de: "der Onegasee" },
  peipus: { en: "Lake Peipus", de: "der Peipussee" }, ijsselmeer: { en: "the IJsselmeer", de: "das IJsselmeer" }, balaton: { en: "Lake Balaton", de: "der Plattensee" }, balkhash: { en: "Lake Balkhash", de: "der Balchaschsee" }, issykkul: { en: "Issyk-Kul", de: "der Yssykköl" },
  northaral: { en: "the North Aral Sea", de: "der Nördliche Aralsee" }, southaral: { en: "the South Aral Sea", de: "der Südliche Aralsee" }, tonlesap: { en: "Tonlé Sap", de: "der Tonle Sap" }, van: { en: "Lake Van", de: "der Vansee" }, urmia: { en: "Lake Urmia", de: "der Urmiasee" },
};

export const LINES: Record<LineId, { lat: number; name: Words; say: Words }> = {
  equator: { lat: 0, name: { en: "Equator", de: "Äquator" }, say: { en: "the Equator", de: "der Äquator" } },
  cancer: { lat: 23.44, name: { en: "Tropic of Cancer", de: "Nördlicher Wendekreis" }, say: { en: "the Tropic of Cancer", de: "der nördliche Wendekreis" } },
  capricorn: { lat: -23.44, name: { en: "Tropic of Capricorn", de: "Südlicher Wendekreis" }, say: { en: "the Tropic of Capricorn", de: "der südliche Wendekreis" } },
  circle: { lat: 66.56, name: { en: "Arctic Circle", de: "Polarkreis" }, say: { en: "the Arctic Circle", de: "der Polarkreis" } },
};

/** Headings of the pages, and how to say them after "shows" where that differs. */
export const TITLES: Record<string, { name: Words; shows?: Words }> = {
  west: { name: { en: "Western Europe", de: "Westeuropa" } },
  north: { name: { en: "Northern Europe", de: "Nordeuropa" } },
  central: { name: { en: "Central Europe", de: "Mitteleuropa" } },
  med: { name: { en: "The Mediterranean", de: "Mittelmeerraum" }, shows: { en: "the Mediterranean", de: "den Mittelmeerraum" } },
  westafrica: { name: { en: "West Africa", de: "Westafrika" } },
  eastafrica: { name: { en: "East Africa", de: "Ostafrika" } },
  southafrica: { name: { en: "Southern Africa", de: "Südliches Afrika" }, shows: { en: "Southern Africa", de: "das südliche Afrika" } },
  arabia: { name: { en: "Arabian Peninsula", de: "Arabische Halbinsel" }, shows: { en: "the Arabian Peninsula", de: "die Arabische Halbinsel" } },
  centralasia: { name: { en: "Central Asia", de: "Zentralasien" } },
  southasia: { name: { en: "South Asia", de: "Südasien" } },
  southeast: { name: { en: "South-East Asia", de: "Südostasien" } },
  oceania: { name: { en: "Australia and Oceania", de: "Australien und Ozeanien" } },
  southamerica: { name: { en: "South America", de: "Südamerika" } },
  caribbean: { name: { en: "Central America and Caribbean", de: "Mittelamerika und Karibik" }, shows: { en: "Central America and the Caribbean", de: "Mittelamerika und die Karibik" } },
  northamerica: { name: { en: "North America", de: "Nordamerika" } },
  northatlantic: { name: { en: "North Atlantic", de: "Nordatlantik" }, shows: { en: "the North Atlantic", de: "den Nordatlantik" } },
  east: { name: { en: "Eastern Europe", de: "Osteuropa" } },
  northafrica: { name: { en: "North Africa", de: "Nordafrika" } },
};

/** Big cities many people take for the capital, and until when some of them really were. */
export const CITIES: Record<string, { code: Code; at: Spot; name: Words; until?: number }> = {
  barcelona: { code: "ESP", at: [2.17, 41.39], name: { en: "Barcelona", de: "Barcelona" } },
  milan: { code: "ITA", at: [9.19, 45.46], name: { en: "Milan", de: "Mailand" } },
  munich: { code: "DEU", at: [11.58, 48.14], name: { en: "Munich", de: "München" } },
  krakow: { code: "POL", at: [19.94, 50.06], name: { en: "Kraków", de: "Krakau" } },
  gothenburg: { code: "SWE", at: [11.97, 57.71], name: { en: "Gothenburg", de: "Göteborg" } },
  bergen: { code: "NOR", at: [5.32, 60.39], name: { en: "Bergen", de: "Bergen" } },
  lagos: { code: "NGA", at: [3.38, 6.52], name: { en: "Lagos", de: "Lagos" } },
  daressalaam: { code: "TZA", at: [39.21, -6.79], name: { en: "Dar es Salaam", de: "Daressalam" } },
  dubai: { code: "ARE", at: [55.27, 25.2], name: { en: "Dubai", de: "Dubai" } },
  jeddah: { code: "SAU", at: [39.19, 21.49], name: { en: "Jeddah", de: "Dschidda" } },
  almaty: { code: "KAZ", at: [76.89, 43.24], name: { en: "Almaty", de: "Almaty" } },
  samarkand: { code: "UZB", at: [66.96, 39.65], name: { en: "Samarkand", de: "Samarkand" } },
  mumbai: { code: "IND", at: [72.88, 19.08], name: { en: "Mumbai", de: "Mumbai" } },
  yangon: { code: "MMR", at: [96.2, 16.87], name: { en: "Yangon", de: "Rangun" } },
  saigon: { code: "VNM", at: [106.63, 10.82], name: { en: "Ho Chi Minh City", de: "Ho-Chi-Minh-Stadt" } },
  sydney: { code: "AUS", at: [151.21, -33.87], name: { en: "Sydney", de: "Sydney" } },
  auckland: { code: "NZL", at: [174.76, -36.85], name: { en: "Auckland", de: "Auckland" } },
  rio: { code: "BRA", at: [-43.17, -22.91], name: { en: "Rio de Janeiro", de: "Rio de Janeiro" } },
  saopaulo: { code: "BRA", at: [-46.63, -23.55], name: { en: "São Paulo", de: "São Paulo" } },
  newyork: { code: "USA", at: [-74.01, 40.71], name: { en: "New York", de: "New York" } },
  chicago: { code: "USA", at: [-87.63, 41.88], name: { en: "Chicago", de: "Chicago" } },
  toronto: { code: "CAN", at: [-79.38, 43.65], name: { en: "Toronto", de: "Toronto" } },
};

import type { Country, Locale } from "./types";

/**
 * The snapshot lists languages alphabetically and mixes official languages with
 * dialects and widely spoken ones ("Austro-Bavarian German" for Austria, Russian
 * for Azerbaijan, Guaraní before Spanish for Argentina). Questions and clues need
 * the languages a player can actually look up, most recognizable one first.
 */
const OFFICIAL: Record<string, string[]> = {
  ARG: ["Spanish"], AUT: ["German"], AZE: ["Azerbaijani"], BEL: ["Dutch", "French", "German"], BLZ: ["English"],
  BOL: ["Spanish", "Quechua", "Aymara", "Guaraní"], CHE: ["German", "French", "Italian", "Romansh"], CZE: ["Czech"],
  GNQ: ["Spanish", "French", "Portuguese"], IND: ["Hindi", "English"], ISR: ["Hebrew"], JAM: ["English"],
  IRN: ["Persian"], LUX: ["Luxembourgish", "French", "German"], MDA: ["Romanian"], NAM: ["English"],
  NOR: ["Norwegian"], PER: ["Spanish", "Quechua", "Aymara"], PRY: ["Spanish", "Guaraní"], SDN: ["Arabic", "English"],
  TJK: ["Tajik"], TKM: ["Turkmen"], TZA: ["Swahili", "English"], UZB: ["Uzbek"], VAT: ["Italian", "Latin"],
  BDI: ["Kirundi", "French", "English"], ERI: ["Tigrinya", "Arabic", "English"], COM: ["Comorian", "Arabic", "French"],
  HTI: ["Haitian Creole", "French"], KIR: ["Gilbertese", "English"], MDG: ["Malagasy", "French"], MLT: ["Maltese", "English"],
  MHL: ["Marshallese", "English"], MYS: ["Malay"], NRU: ["Nauruan", "English"], PAK: ["Urdu", "English"],
  PHL: ["Filipino", "English"], PLW: ["Palauan", "English"], RWA: ["Kinyarwanda", "English", "French", "Swahili"],
  SOM: ["Somali", "Arabic"], TLS: ["Tetum", "Portuguese"], TON: ["Tongan", "English"], TUV: ["Tuvaluan", "English"],
  WSM: ["Samoan", "English"], ZWE: ["English", "Shona", "Northern Ndebele"], ZAF: ["Zulu", "Xhosa", "Afrikaans", "English"],
  LBN: ["Arabic"], KEN: ["Swahili", "English"], AFG: ["Pashto", "Dari"],
};

const CANONICAL: Record<string, string> = {
  "Austro-Bavarian German": "German", "Swiss German": "German", Moldavian: "Romanian", "Persian (Farsi)": "Persian",
  "Norwegian Bokmål": "Norwegian", "Norwegian Nynorsk": "Norwegian", "Southern Sotho": "Sotho", Nauru: "Nauruan",
  Dari: "Dari", Sorani: "Kurdish",
};

/** One name per language, whatever variant the snapshot uses. */
export function canonicalLanguage(name: string): string {
  return CANONICAL[name] ?? name;
}

/** Official languages, the most recognizable one first. */
export function officialLanguages(country: Country): string[] {
  return OFFICIAL[country.cca3] ?? [...new Set(country.languages.map(canonicalLanguage))];
}

/** Every language that would be a defensible answer for this country (official, regional or widely spoken). */
export function defensibleLanguages(country: Country): Set<string> {
  return new Set([...officialLanguages(country), ...country.languages.map(canonicalLanguage)]);
}

const LANGUAGE_DE: Record<string, string> = {
  Afrikaans: "Afrikaans", Albanian: "Albanisch", Amharic: "Amharisch", Arabic: "Arabisch", Aramaic: "Aramäisch",
  Armenian: "Armenisch", Aymara: "Aymara", Azerbaijani: "Aserbaidschanisch", Belarusian: "Belarussisch",
  "Belizean Creole": "Belize-Kreol", Bengali: "Bengalisch", Berber: "Berberisch", Bislama: "Bislama", Bosnian: "Bosnisch",
  Bulgarian: "Bulgarisch", Burmese: "Birmanisch", Catalan: "Katalanisch", Chewa: "Chichewa", Chibarwe: "Chibarwe",
  Chinese: "Chinesisch", Comorian: "Komorisch", Croatian: "Kroatisch", Czech: "Tschechisch", Danish: "Dänisch", Dari: "Dari",
  Dutch: "Niederländisch", Dzongkha: "Dzongkha", English: "Englisch", Estonian: "Estnisch", "Fiji Hindi": "Fidschi-Hindi",
  Fijian: "Fidschianisch", Filipino: "Filipino", Finnish: "Finnisch", French: "Französisch", Georgian: "Georgisch",
  German: "Deutsch", Gilbertese: "Kiribatisch", Greek: "Griechisch", Guaraní: "Guaraní", "Haitian Creole": "Haitianisch",
  Hebrew: "Hebräisch", Herero: "Herero", Hindi: "Hindi", "Hiri Motu": "Hiri Motu", Hungarian: "Ungarisch",
  Icelandic: "Isländisch", Indonesian: "Indonesisch", Irish: "Irisch", Italian: "Italienisch", "Jamaican Patois": "Jamaika-Kreolisch",
  Japanese: "Japanisch", Kalanga: "Kalanga", Kazakh: "Kasachisch", Khmer: "Khmer", Khoekhoe: "Khoekhoe", Khoisan: "Khoisan",
  Kikongo: "Kikongo", Kinyarwanda: "Kinyarwanda", Kirundi: "Kirundi", Korean: "Koreanisch", Kurdish: "Kurdisch",
  Kwangali: "Kwangali", Kyrgyz: "Kirgisisch", Lao: "Laotisch", Latin: "Latein", Latvian: "Lettisch", Lingala: "Lingala",
  Lithuanian: "Litauisch", Lozi: "Lozi", Luxembourgish: "Luxemburgisch", Macedonian: "Mazedonisch", Malagasy: "Malagassisch",
  Malay: "Malaiisch", Maldivian: "Dhivehi", Maltese: "Maltesisch", Marshallese: "Marshallesisch", "Mauritian Creole": "Morisyen",
  Mongolian: "Mongolisch", Montenegrin: "Montenegrinisch", Māori: "Māori", Nauruan: "Nauruisch", Ndau: "Ndau", Ndonga: "Ndonga",
  Nepali: "Nepali", "New Zealand Sign Language": "Neuseeländische Gebärdensprache", "Northern Ndebele": "Nord-Ndebele",
  "Northern Sotho": "Nord-Sotho", Norwegian: "Norwegisch", Palauan: "Palauisch", Pashto: "Paschtu", Persian: "Persisch",
  Polish: "Polnisch", Portuguese: "Portugiesisch", Quechua: "Quechua", Romanian: "Rumänisch", Romansh: "Rätoromanisch",
  Russian: "Russisch", Sami: "Samisch", Samoan: "Samoanisch", Sango: "Sango", Serbian: "Serbisch",
  "Seychellois Creole": "Seychellenkreol", Shona: "Shona", Sinhala: "Singhalesisch", Slovak: "Slowakisch", Slovene: "Slowenisch",
  Somali: "Somali", Sotho: "Sesotho", "Southern Ndebele": "Süd-Ndebele", Spanish: "Spanisch", Swahili: "Suaheli",
  Swazi: "Siswati", Swedish: "Schwedisch", Tajik: "Tadschikisch", Tamil: "Tamil", Tetum: "Tetum", Thai: "Thailändisch",
  Tigrinya: "Tigrinya", "Tok Pisin": "Tok Pisin", Tonga: "Chitonga", Tongan: "Tongaisch", Tshiluba: "Tshiluba", Tsonga: "Tsonga",
  Tswana: "Setswana", Turkish: "Türkisch", Turkmen: "Turkmenisch", Tuvaluan: "Tuvaluisch", Ukrainian: "Ukrainisch",
  "Upper Guinea Creole": "Guineakreol", Urdu: "Urdu", Uzbek: "Usbekisch", Venda: "Venda", Vietnamese: "Vietnamesisch",
  Xhosa: "Xhosa", "Zimbabwean Sign Language": "Simbabwische Gebärdensprache", Zulu: "Zulu",
};

export function languageLabel(name: string, locale: Locale): string {
  const canonical = canonicalLanguage(name);
  return locale === "de" ? LANGUAGE_DE[canonical] ?? canonical : canonical;
}

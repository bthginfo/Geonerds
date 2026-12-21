import type { Locale } from "./types";

// Base monetary units, so we can drop the country adjective (e.g. "Chinese yuan" → "Yuan").
const CURRENCY_UNITS = new Set([
  "dollar", "pound", "franc", "peso", "dinar", "rupee", "krona", "krone", "ruble", "rouble", "real",
  "yuan", "renminbi", "yen", "won", "rand", "lira", "dirham", "riyal", "rial", "ringgit", "baht",
  "dong", "kip", "kyat", "taka", "rupiah", "shilling", "birr", "naira", "cedi", "leu", "lev", "forint",
  "zloty", "koruna", "kuna", "denar", "dram", "lari", "manat", "som", "somoni", "tenge", "hryvnia",
  "guarani", "sol", "boliviano", "colon", "colón", "quetzal", "lempira", "cordoba", "córdoba", "balboa",
  "gourde", "escudo", "metical", "kwacha", "pula", "dalasi", "leone", "ariary", "ouguiya", "vatu",
  "tala", "dobra", "nakfa", "loti", "lilangeni", "ngultrum", "afghani", "rufiyaa", "euro", "dollars",
  // Previously missing: without these the full name ("Icelandic króna") named the country.
  "lek", "kwanza", "mark", "riel", "króna", "shekel", "tögrög", "kina", "guaraní", "złoty", "tālā", "paʻanga",
  "soʻm", "bolívar", "đồng",
]);

/** Spellings players know better than the snapshot's native ones. */
const UNIT_SPELLING: Record<string, string> = { tālā: "Tala", đồng: "Dong", "soʻm": "Som", "paʻanga": "Paʻanga" };

/** German forms where they differ. One German name per English unit, so options stay distinct. */
const CURRENCY_DE: Record<string, string> = {
  Pound: "Pfund", Rupee: "Rupie", Ruble: "Rubel", Shilling: "Schilling", Hryvnia: "Hrywnja", Lev: "Lew",
  Shekel: "Schekel",
};

/** Base unit in the reader's language ("Pound" / "Pfund"). */
export function currencyLabel(name: string, locale: Locale): string {
  if (locale === "de" && name === "Swiss franc") return "Franken";
  const unit = simplifyCurrency(name);
  return locale === "de" ? CURRENCY_DE[unit] ?? unit : unit;
}

/** Reduce a currency name to its base unit, dropping the country adjective. */
export function simplifyCurrency(name: string): string {
  for (const w of name.split(/[\s-]+/)) {
    if (CURRENCY_UNITS.has(w.toLowerCase())) {
      const spelling = UNIT_SPELLING[w.toLowerCase()];
      if (spelling) return spelling;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }
  }
  return name;
}

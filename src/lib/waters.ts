import type { Difficulty } from "@/lib/types";

export interface Water {
  id: string;
  kind: "river" | "lake";
  name: string;
  nameDe?: string;
  accepted: string[];
  tier: 1 | 2 | 3;
  geometry: GeoJSON.Geometry;
}

/** Names for display and extra accepted spellings where the map data is patchy. [English, German, …also accepted] */
const NAMES: Record<string, [string, string, ...string[]]> = {
  r7: ["Lena", "Lena"], r8: ["Volga", "Wolga"], r10: ["Vilyuy", "Wiljui"], r11: ["Lower Tunguska", "Untere Tunguska"],
  r12: ["Olenyok", "Olenjok", "Olenek"], r16: ["Irtysh", "Irtysch"], r18: ["Kolyma", "Kolyma"],
  r21: ["Amazon", "Amazonas"], r22: ["Nile", "Nil"], r23: ["Pechora", "Petschora"], r24: ["Orange River", "Oranje", "Orange", "Oranjefluss"],
  r25: ["Indigirka", "Indigirka"], r27: ["Yenisei", "Jenissei", "Yenisey"], r32: ["Rio Grande", "Rio Grande", "Rio Bravo", "Rio Bravo del Norte"],
  r37: ["Rio Grande (Paraná)", "Rio Grande (Paraná)", "Grande", "Rio Grande"], r38: ["Syr Darya", "Syrdarja"],
  r44: ["Rio Negro", "Rio Negro", "Negro"], r45: ["Orinoco", "Orinoko"], r46: ["Zambezi", "Sambesi"], r54: ["Dniester", "Dnister", "Dnjestr"],
  l3: ["Lake Erie", "Eriesee", "Erie"], l5: ["Lake Malawi", "Malawisee", "Malawi", "Lake Nyasa", "Nyasa", "Njassasee"],
  l6: ["Lake Victoria", "Victoriasee", "Victoria", "Viktoriasee", "Victoria Nyanza"],
  l12: ["Lake Saint Clair", "Lake St. Clair", "Saint Clair", "St. Clair"], l15: ["Lake Nicaragua", "Nicaraguasee", "Lago de Nicaragua", "Nicaragua"],
  l17: ["Lake Titicaca", "Titicacasee", "Titicaca", "Lago Titicaca"], l18: ["Cedar Lake", "Cedar Lake", "Cedar"],
  l22: ["Lake Superior", "Oberer See", "Superior"], l24: ["Laguna Madre", "Laguna Madre"], l25: ["Wollaston Lake", "Wollaston Lake", "Wollaston"],
  l30: ["Issyk-Kul", "Yssykköl", "Issyk Kul", "Ysyk Köl"], l31: ["Lake of the Woods", "Lake of the Woods", "Woods"], l33: ["Reindeer Lake", "Reindeer Lake", "Reindeer"],
  l34: ["Oneida Lake", "Oneida Lake", "Oneida"], l35: ["Iliamna Lake", "Iliamna Lake", "Iliamna"], l36: ["Lake Tahoe", "Lake Tahoe", "Tahoe", "Tahoesee"],
  l38: ["Lake Winnebago", "Lake Winnebago", "Winnebago"], l39: ["Nettilling Lake", "Nettilling Lake", "Nettilling"],
  l40: ["Lake Turkana", "Turkanasee", "Turkana", "Lake Rudolf", "Rudolfsee"], l42: ["Baker Lake", "Baker Lake", "Baker"],
};

export function withDisplayNames(water: Water): Water {
  const names = NAMES[water.id];
  if (!names) return water;
  const [name, nameDe, ...more] = names;
  return { ...water, name, nameDe, accepted: [...new Set([name, nameDe, ...more])] };
}

let cache: Promise<Water[]> | null = null;

export function loadWaters(): Promise<Water[]> {
  if (!cache) {
    cache = fetch("/geo/waters.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load waters (${response.status})`);
        return response.json() as Promise<Water[]>;
      })
      .then((waters) => waters.map(withDisplayNames))
      // A failed request must not block every later attempt.
      .catch((error) => { cache = null; throw error; });
  }
  return cache;
}

export function waterLabel(w: Water, locale: string): string {
  return locale === "de" && w.nameDe ? w.nameDe : w.name;
}

export function waterPoolForDifficulty(waters: Water[], difficulty: Difficulty): Water[] {
  const maxTier = difficulty === "easy" ? 1 : difficulty === "medium" ? 2 : 3;
  return waters.filter((water) => water.tier <= maxTier);
}

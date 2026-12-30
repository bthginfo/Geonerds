import type { Locale } from "@/lib/types";

interface Stretch extends Record<Locale, string> {
  /** Eastern end of the stretch in degrees; it begins where the one before ends. */
  to: number;
  land?: string;
}

/** Once around the equator from the date line eastwards, after Natural Earth. "They meet …" */
export const EQUATOR: readonly Stretch[] = [
  { to: -91.6, en: "over the Pacific", de: "über dem Pazifik" },
  { to: -91.24, land: "ECU", en: "on the Galápagos Islands in Ecuador", de: "auf den Galápagos-Inseln in Ecuador" },
  { to: -80.1, en: "over the Pacific, between the Galápagos and Ecuador", de: "über dem Pazifik zwischen den Galápagos-Inseln und Ecuador" },
  { to: -75.52, land: "ECU", en: "in Ecuador", de: "in Ecuador" },
  { to: -70.06, land: "COL", en: "in southern Colombia", de: "im Süden Kolumbiens" },
  { to: -51.1, land: "BRA", en: "in northern Brazil", de: "im Norden Brasiliens" },
  { to: -49.36, en: "at the mouth of the Amazon in Brazil", de: "an der Mündung des Amazonas in Brasilien" },
  { to: 9.36, en: "over the Atlantic", de: "über dem Atlantik" },
  { to: 13.94, land: "GAB", en: "in Gabon", de: "in Gabun" },
  { to: 17.78, land: "COG", en: "in the Republic of the Congo", de: "in der Republik Kongo" },
  { to: 29.72, land: "COD", en: "in the Democratic Republic of the Congo", de: "in der Demokratischen Republik Kongo" },
  { to: 32.2, land: "UGA", en: "in Uganda", de: "in Uganda" },
  { to: 33.95, land: "UGA", en: "over Lake Victoria", de: "über dem Viktoriasee" },
  { to: 40.98, land: "KEN", en: "in Kenya", de: "in Kenia" },
  { to: 42.9, land: "SOM", en: "in Somalia", de: "in Somalia" },
  { to: 97, en: "over the Indian Ocean", de: "über dem Indischen Ozean" },
  { to: 99.72, en: "over the sea off Sumatra", de: "über dem Meer vor Sumatra" },
  { to: 103.82, land: "IDN", en: "on the Indonesian island of Sumatra", de: "auf der indonesischen Insel Sumatra" },
  { to: 109.16, en: "over the sea between Sumatra and Borneo", de: "über dem Meer zwischen Sumatra und Borneo" },
  { to: 117.54, land: "IDN", en: "in the Indonesian part of Borneo", de: "im indonesischen Teil von Borneo" },
  { to: 119.6, en: "over the sea between Borneo and Sulawesi", de: "über dem Meer zwischen Borneo und Sulawesi" },
  { to: 120.1, land: "IDN", en: "on the Indonesian island of Sulawesi", de: "auf der indonesischen Insel Sulawesi" },
  { to: 127.4, en: "over the sea off Sulawesi", de: "über dem Meer vor Sulawesi" },
  { to: 127.95, land: "IDN", en: "on the Indonesian island of Halmahera", de: "auf der indonesischen Insel Halmahera" },
  { to: 131.5, en: "over the sea between Halmahera and New Guinea", de: "über dem Meer zwischen Halmahera und Neuguinea" },
  { to: 180, en: "over the Pacific", de: "über dem Pazifik" },
];

export const equatorAt = (lng: number): Stretch => EQUATOR.find((stretch) => lng <= stretch.to) ?? EQUATOR[EQUATOR.length - 1];

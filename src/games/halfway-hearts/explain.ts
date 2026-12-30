import { distanceKm, wrapLng, type LatLng } from "@/components/globe/math";
import { countryName, getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import type { City } from "./cities";
import { equatorAt } from "./equator";
import { citiesOf, type Round } from "./logic";
import { judgeHeart, judgePoles, type Verdict } from "./scoring";
import { TEXTS } from "./texts";

/** Nearer than this a distance in kilometres would only be noise. */
const CLOSE_KM = 30;

export const homeOf = (city: City, locale: Locale) => city.region?.[locale] ?? countryName(getCountryByCca3(city.cca3)!, locale);

/** The names on both sides of the question. */
export function namesOf({ couple }: Round, locale: Locale): [string, string] {
  const x = TEXTS[locale];
  return couple ? (citiesOf(couple).map((city) => city[locale]) as [string, string]) : [x.bear, x.penguin];
}

/** The nearest point that is exactly right: the middle, or the equator due north or south of the heart. */
export const goalOf = (round: Round, heart: LatLng): LatLng => (round.couple ? round.middle : { lat: 0, lng: heart.lng });

/** Degrees between a heart that missed the equator and the birds, so that neither hides the other. */
const ASIDE = 32;
/** From pole to pole they meet where the player's heart points to, or beside it. */
export const roundWith = (round: Round, heart: LatLng): Round => (round.couple ? round : { ...round, middle: { lat: 0, lng: wrapLng(heart.lng + (judgePoles(heart).good ? 0 : ASIDE)) } });

export const judgeRound = (round: Round, heart: LatLng): Verdict => (round.couple ? judgeHeart(heart, round.middle, round.reach) : judgePoles(heart));

/** Halfway along a straight line on a school atlas (Mercator). */
export function flatMiddle(a: LatLng, b: LatLng): LatLng {
  const up = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return { lat: (Math.atan(Math.exp((up(a.lat) + up(b.lat)) / 2)) * 360) / Math.PI - 90, lng: wrapLng(a.lng + wrapLng(b.lng - a.lng) / 2) };
}

/** The usual mistake: the heart fits a flat map, but not the globe. */
export function fellForTheMap({ couple, a, b, middle, reach }: Round, heart: LatLng, verdict: Verdict): boolean {
  if (!couple || verdict.good) return false;
  const flat = flatMiddle(a, b);
  return distanceKm(flat, middle) > reach * 1.6 && distanceKm(flat, heart) < Math.min(reach * 1.3, verdict.km);
}

/** Closer to the equator than this, a heart sits on the line as far as anybody can see. */
const ON_THE_LINE_KM = 60;

/** How close it was, for the list of answers after the run. */
export function howClose({ couple }: Round, verdict: Verdict, locale: Locale): string {
  const x = TEXTS[locale], km = x.km(verdict.km);
  if (couple) return verdict.spot ? x.exact : x.off(km);
  return verdict.km < ON_THE_LINE_KM ? x.onEquator : x.equatorWrong(km);
}

export interface Explanation { title: string; answer: string; lines: string[] }

/** What the panel says after the birds have met. */
export function explain(round: Round, heart: LatLng, verdict: Verdict, locale: Locale): Explanation {
  const x = TEXTS[locale], km = x.km(verdict.km), { couple, middle } = round;
  if (!couple) {
    return {
      title: verdict.km < ON_THE_LINE_KM ? x.equatorSpot : verdict.good ? x.equatorRight(km) : x.equatorWrong(km),
      answer: x.they(equatorAt(wrapLng(middle.lng))[locale]),
      lines: [x.equator, x.never],
    };
  }
  const off = couple.near && distanceKm(middle, couple.near);
  const near = off === undefined ? "" : off < CLOSE_KM ? x.close(couple.near![locale]) : x.from(x.km(off), couple.near![locale]);
  return {
    title: verdict.spot ? x.spot : verdict.good ? x.right(km) : x.wrong(km),
    answer: x.they(couple.meet[locale] + near),
    lines: [...(fellForTheMap(round, heart, verdict) ? [x.flat(middle.lat > flatMiddle(round.a, round.b).lat)] : []), [couple.since && x.since(couple.since), couple.fact[locale]].filter(Boolean).join(" ")],
  };
}

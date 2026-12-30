import { FlagImage } from "@/components/flag-image";
import { getCountryByCca3 } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { citiesOf, type Round } from "./logic";
import { heartEdge } from "./heart-shape";
import css from "./halfway.module.css";
import { homeOf, namesOf } from "./explain";
import { TEXTS } from "./texts";

const edge = Array.from({ length: 25 }, (_, i) => heartEdge(i / 24));
/** The outline of the heart for pictures in the page, 20 units tall, tip at 0,0. */
export const HEART_PATH = `M${[...edge, ...edge.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => `${(x * 20).toFixed(2)} ${(-y * 20).toFixed(2)}`).join("L")}Z`;

/** Two names on a string with a heart in the middle: that is the whole question. */
export function Question({ round, locale }: { round: Round; locale: Locale }) {
  const x = TEXTS[locale], names = namesOf(round, locale), cities = round.couple && citiesOf(round.couple);
  const side = (i: 0 | 1) => {
    const city = cities?.[i];
    return (
      <span className="min-w-0">
        <span className={css.name}>{names[i]}</span>
        <span className={css.home}>
          {city && <FlagImage code={getCountryByCca3(city.cca3)!.flag} className="w-5 shrink-0 rounded-[2px]" />}
          <span className="min-w-0 truncate">{city ? homeOf(city, locale) : i ? x.southPole : x.northPole}</span>
        </span>
      </span>
    );
  };
  return (
    <h2 className={css.couple}>
      <span className="sr-only">{x.question(names[0], names[1])}</span>
      <span aria-hidden className="contents">
        {side(0)}
        <svg viewBox="-29 -10 58 40" className="h-10 w-full overflow-visible">
          <path d="M-29 -4Q0 13 29 -4" fill="none" stroke="#e19aa8" strokeWidth="2" strokeLinecap="round" />
          <path d={HEART_PATH} transform="translate(0 24)" fill="#e8447c" />
          <path d={HEART_PATH} transform="translate(0 24)" fill="#b31555" style={{ clipPath: "inset(0 0 0 50%)" }} />
        </svg>
        {side(1)}
      </span>
    </h2>
  );
}

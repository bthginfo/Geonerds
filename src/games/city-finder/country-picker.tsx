"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, Shuffle, X } from "lucide-react";
import type { Difficulty, Locale } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";
import { COUNTRIES, countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { normalize } from "@/lib/fuzzy";
import { regionLabel } from "@/lib/regions";
import { cn } from "@/lib/utils";
import { useDex } from "@/store/dex";
import { cityPool, playableCountryCodes, roundsFor, type City } from "./logic";

/** Well-known countries first, those of the reader's own language ahead (only the ones with enough cities appear). */
const POPULAR: Record<Locale, string[]> = {
  de: ["DEU", "AUT", "CHE", "ITA", "ESP", "FRA", "GBR", "USA", "NLD", "POL", "TUR", "GRC", "JPN", "BRA", "IND", "AUS", "CAN", "MEX"],
  en: ["USA", "GBR", "CAN", "AUS", "IRL", "DEU", "FRA", "ITA", "ESP", "IND", "JPN", "BRA", "MEX", "NLD", "ZAF", "NZL", "POL", "CHN"],
};
const CONTINENTS = ["Europe", "Asia", "Africa", "Americas", "Oceania"];

interface Option {
  cca3: string;
  cca2: string;
  region: string;
  name: string;
  keys: string[];
  rounds: number;
}

/** One screen: search, a tab per continent and flags in their own scroll area. A tap starts the run. */
export function CountryPicker({ countries, difficulty, roundCount, initial, attribution, onPick }: {
  countries: Record<string, City[]>;
  difficulty: Difficulty;
  roundCount: number;
  /** The country of the last run. */
  initial: string | null;
  attribution: string;
  onPick: (cca3: string) => void;
}) {
  const { t, locale } = useT();
  const hits = useDex((state) => state.hits);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("popular");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Typing works at once where there is a keyboard; on a phone it would only open the keypad.
  useEffect(() => { if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true }); }, []);

  const options = useMemo<Option[]>(() => {
    const playable = new Set(playableCountryCodes(countries, difficulty));
    return COUNTRIES.filter((country) => playable.has(country.cca3))
      .map((country) => ({
        cca3: country.cca3,
        cca2: country.cca2.toLowerCase(),
        region: country.region,
        name: countryName(country, locale),
        keys: [...countryAccepted(country), country.cca3].map(normalize),
        rounds: roundsFor(cityPool(countries[country.cca3], difficulty).length, roundCount),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [countries, difficulty, roundCount, locale]);
  const byCode = useMemo(() => new Map(options.map((option) => [option.cca3, option])), [options]);

  const needle = normalize(query);
  const shown = useMemo(() => {
    if (needle) {
      const rank = (option: Option) => (option.keys.includes(needle) ? 0 : option.keys.some((key) => key.startsWith(needle)) ? 1 : option.keys.some((key) => key.includes(needle)) ? 2 : 3);
      return [0, 1, 2].flatMap((level) => options.filter((option) => rank(option) === level));
    }
    if (group !== "popular") return options.filter((option) => option.region === group);
    return [...new Set([initial ?? "", ...POPULAR[locale]])].flatMap((code) => byCode.get(code) ?? []);
  }, [needle, group, options, byCode, initial, locale]);

  function show(next: string) {
    setGroup(next);
    setQuery("");
    listRef.current?.scrollTo({ top: 0 });
  }
  function random() {
    const pool = options.filter((option) => option.cca3 !== initial);
    if (pool.length) onPick(pool[Math.floor(Math.random() * pool.length)].cca3);
  }
  // Only worth a word where a small country cuts the run short, or where the country decides its length.
  const note = (option: Option) => (!roundCount || option.rounds < roundCount ? t("cityfinder.pick.cities", { n: option.rounds }) : null);

  return (
    <section className="mx-auto flex h-[calc(100dvh-3.6rem)] w-full max-w-5xl flex-col px-4 pt-3 sm:px-6 lg:pt-7" aria-labelledby="city-finder-pick-title">
      <div className="lg:flex lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0">
          <h1 id="city-finder-pick-title" className="font-display text-[26px] font-bold leading-none lg:text-4xl">{t("cityfinder.pick.title")}</h1>
          <p className="mt-1.5 text-sm leading-snug text-muted-foreground lg:mt-2">{t(`cityfinder.pool.${difficulty}`)}</p>
        </div>
        <div className="mt-2.5 flex gap-2 lg:mt-0 lg:w-[25rem] lg:shrink-0">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); listRef.current?.scrollTo({ top: 0 }); }}
              onKeyDown={(event) => { if (event.key === "Enter" && needle && shown[0]) { event.preventDefault(); onPick(shown[0].cca3); } }}
              placeholder={t("cityfinder.pick.search")}
              aria-label={t("cityfinder.pick.search")}
              autoComplete="off"
              enterKeyHint="go"
              className="geo-control w-full [&::-webkit-search-cancel-button]:hidden"
              style={{ paddingLeft: 36, paddingRight: 44 }}
            />
            {query && (
              <button type="button" onClick={() => { setQuery(""); inputRef.current?.focus(); }} aria-label={t("cityfinder.pick.clear")}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
          <Button variant="secondary" onClick={random} className="shrink-0" aria-label={t("cityfinder.pick.random")} title={t("cityfinder.pick.random")}>
            <Shuffle className="h-4 w-4" aria-hidden />{t("cityfinder.pick.randomShort")}
          </Button>
        </div>
      </div>

      <div role="group" aria-label={t("cityfinder.pick.groups")} className="geo-category-scroll -mx-4 mt-2 flex shrink-0 gap-1 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mt-5">
        {["popular", ...CONTINENTS].map((value) => {
          const active = !needle && group === value;
          return (
            <button key={value} type="button" aria-pressed={active} onClick={() => show(value)}
              className={cn("min-h-11 shrink-0 rounded-full px-3.5 font-display text-[16px] font-semibold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:text-lg",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              {value === "popular" ? t("cityfinder.pick.popular") : regionLabel(value, locale)}
            </button>
          );
        })}
      </div>

      <div ref={listRef} className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-1.5 sm:-mx-6 sm:px-6">
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("cityfinder.pick.noResults", { query: query.trim() })}</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6 lg:gap-3">
            {shown.map((option, index) => {
              const first = Boolean(needle) && index === 0;
              const done = (hits[option.cca3]?.["city-finder"] ?? 0) > 0;
              const extra = !needle && option.cca3 === initial ? t("cityfinder.pick.last") : note(option);
              return (
                <li key={option.cca3}>
                  <button type="button" onClick={() => onPick(option.cca3)} lang={locale}
                    className={cn(
                      "relative flex h-full min-h-24 w-full flex-col items-center justify-center gap-2 rounded-2xl bg-card px-1.5 py-2.5 text-center shadow-[0_1px_2px_oklch(0.2_0.02_255/.08)] ring-1 ring-inset ring-border/70 transition-[transform,box-shadow] duration-150 hover:shadow-md hover:ring-2 hover:ring-primary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[.97] motion-reduce:transition-none motion-reduce:active:scale-100 lg:min-h-28",
                      first && "ring-2 ring-primary",
                    )}>
                    <LazyFlag code={option.cca2} />
                    <span className="w-full hyphens-auto break-words font-display text-[15px] font-semibold leading-[1.08] lg:text-[17px]">{option.name}</span>
                    {extra && <span className="-mt-1.5 text-xs leading-none text-muted-foreground">{extra}</span>}
                    {done && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-success text-white dark:text-emerald-950"><Check className="h-3.5 w-3.5" strokeWidth={3.2} aria-label={t("cityfinder.pick.done")} /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">{attribution}</p>
      </div>
      <p className="sr-only" aria-live="polite">{needle && shown[0] ? t("cityfinder.pick.firstMatch", { country: shown[0].name, n: shown.length }) : ""}</p>
    </section>
  );
}

/** Flags load when they scroll into view (a full continent is several hundred KB). */
function LazyFlag({ code }: { code: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || visible || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);
  return (
    <span ref={ref} className="flex h-9 items-center justify-center lg:h-11" aria-hidden>
      {visible && <FlagImage code={code} className="h-full w-auto max-w-16 rounded-[4px] lg:max-w-20" rounded={false} />}
    </span>
  );
}

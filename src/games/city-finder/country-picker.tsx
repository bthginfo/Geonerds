"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, Shuffle, X } from "lucide-react";
import type { Difficulty } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";
import { COUNTRIES, countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { normalize } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";
import { cityPool, playableCountryCodes, roundsFor, type City } from "./logic";

/** Well-known countries offered as one-tap picks (only those with enough cities appear). */
const QUICK_PICKS = ["DEU", "USA", "FRA", "GBR", "ITA", "ESP", "AUT", "CHE", "NLD", "POL", "JPN", "BRA", "IND", "AUS", "CAN", "MEX"];

interface Option {
  cca3: string;
  cca2: string;
  name: string;
  keys: string[];
  rounds: number;
  cities: number;
}

export function CountryPicker({ countries, difficulty, roundCount, initial, onPick }: {
  countries: Record<string, City[]>;
  difficulty: Difficulty;
  roundCount: number;
  initial: string | null;
  onPick: (cca3: string) => void;
}) {
  const { t, locale } = useT();
  const [query, setQuery] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const options = useMemo<Option[]>(() => {
    const playable = new Set(playableCountryCodes(countries, difficulty));
    return COUNTRIES.filter((country) => playable.has(country.cca3))
      .map((country) => {
        const pool = cityPool(countries[country.cca3], difficulty).length;
        return {
          cca3: country.cca3,
          cca2: country.cca2.toLowerCase(),
          name: countryName(country, locale),
          keys: [...countryAccepted(country), country.cca3].map(normalize),
          rounds: roundsFor(pool, roundCount),
          cities: pool,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [countries, difficulty, roundCount, locale]);
  const byCode = useMemo(() => new Map(options.map((option) => [option.cca3, option])), [options]);
  const [selected, setSelected] = useState<string | null>(() => (initial && byCode.has(initial) ? initial : null));
  const current = selected ? byCode.get(selected) ?? null : null;

  const quick = useMemo(() => QUICK_PICKS.map((code) => byCode.get(code)).filter((option): option is Option => Boolean(option)), [byCode]);
  const needle = normalize(query);
  const matches = useMemo(() => {
    if (!needle) return options;
    const starts = options.filter((option) => option.keys.some((key) => key.startsWith(needle)));
    const contains = options.filter((option) => !starts.includes(option) && option.keys.some((key) => key.includes(needle)));
    return [...starts, ...contains];
  }, [needle, options]);

  function choose(option: Option, how: "pick" | "random" = "pick") {
    setSelected(option.cca3);
    const rounds = t("cityfinder.pick.rounds", { n: option.rounds });
    setAnnouncement(how === "random"
      ? `${t("cityfinder.pick.randomPicked", { country: option.name })}. ${rounds}.`
      : t("cityfinder.pick.selectedAnnounce", { country: option.name, rounds }));
  }

  function random() {
    const pool = options.filter((option) => option.cca3 !== selected);
    if (!pool.length) return;
    choose(pool[Math.floor(Math.random() * pool.length)], "random");
  }

  return (
    <section className="relative mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pt-4" aria-labelledby="city-finder-pick-title">
      <h1 id="city-finder-pick-title" className="text-2xl font-bold tracking-tight">{t("cityfinder.pick.title")}</h1>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t(`cityfinder.pool.${difficulty}`)}</p>

      <div className="mt-4 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matches[0]) { event.preventDefault(); choose(matches[0]); }
            }}
            placeholder={t("cityfinder.pick.search")}
            aria-label={t("cityfinder.pick.search")}
            autoComplete="off"
            enterKeyHint="search"
            className="geo-control w-full [&::-webkit-search-cancel-button]:hidden"
            style={{ paddingLeft: 36, paddingRight: 44 }}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label={t("cityfinder.pick.clear")}
              className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <Button variant="outline" onClick={random} className="relative shrink-0" aria-label={t("cityfinder.pick.random")} title={t("cityfinder.pick.random")}>
          <Shuffle className="h-4 w-4" aria-hidden />
          <span className="max-[359px]:hidden">{t("cityfinder.pick.randomShort")}</span>
        </Button>
      </div>

      {!needle && quick.length > 0 && (
        <div className="mt-5">
          <h2 className="text-sm font-semibold text-muted-foreground">{t("cityfinder.pick.popular")}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {quick.map((option) => (
              <button
                key={option.cca3}
                type="button"
                onClick={() => choose(option)}
                aria-pressed={selected === option.cca3}
                className={cn(
                  "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors",
                  selected === option.cca3 ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
                )}
              >
                <FlagImage code={option.cca2} className="h-4 w-auto shrink-0" rounded={false} />
                <span className="truncate">{option.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <h2 className="mt-6 text-sm font-semibold text-muted-foreground">{needle ? t("cityfinder.pick.matches") : t("cityfinder.pick.all")}</h2>
      {matches.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-card p-4 text-sm text-muted-foreground">{t("cityfinder.pick.noResults", { query: query.trim() })}</p>
      ) : (
        <ul className="mt-2 overflow-hidden rounded-2xl border border-border bg-card">
          {matches.map((option) => {
            const active = selected === option.cca3;
            return (
              <li key={option.cca3} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => choose(option)}
                  aria-pressed={active}
                  className={cn(
                    "flex min-h-13 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors focus-visible:outline-offset-[-2px]",
                    active ? "bg-primary/10" : "hover:bg-muted",
                  )}
                >
                  <LazyFlag code={option.cca2} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{option.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t("cityfinder.pick.cities", { n: option.cities })}
                      {initial === option.cca3 && <> · {t("cityfinder.pick.last")}</>}
                    </span>
                  </span>
                  {active && <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 pb-2 text-center text-xs text-muted-foreground">{t("cityfinder.attribution")}</p>
      <p className="sr-only" aria-live="polite">{announcement}</p>

      <div className="geo-glass sticky bottom-0 z-20 -mx-4 mt-auto border-t border-border/60 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <Button size="lg" className="h-auto min-h-13 w-full whitespace-normal py-2.5" disabled={!current} onClick={() => current && onPick(current.cca3)}>
          {current ? (
            <>
              <FlagImage code={current.cca2} className="h-5 w-auto shrink-0" rounded={false} />
              <span>{t("cityfinder.pick.start", { country: current.name })}</span>
              <span className="font-normal opacity-80">· {t("cityfinder.pick.rounds", { n: current.rounds })}</span>
            </>
          ) : t("cityfinder.pick.none")}
        </Button>
      </div>
    </section>
  );
}

/** Flags in the long list load when they scroll into view (the full set is several MB). */
function LazyFlag({ code }: { code: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || visible || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);
  return (
    <span ref={ref} className="flex h-7 w-10 shrink-0 items-center justify-center" aria-hidden>
      {visible ? <FlagImage code={code} className="max-h-7 h-6 w-auto max-w-10" rounded={false} /> : <span className="h-6 w-9 rounded bg-muted" />}
    </span>
  );
}

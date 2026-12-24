"use client";

import { useId, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, Search, Target } from "lucide-react";
import { countryName } from "@/data/countries";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { getFlagPolicyNote } from "@/lib/flag-policy";
import { cn, formatNumber } from "@/lib/utils";
import type { Country } from "@/lib/types";
import { usePracticeRounds } from "@/components/game/game-help";
import type { MapArrow } from "@/components/map/world-map";
import { RoundFeedback, VisualGameFrame, useVisualSession, type VisualPlayHandlers, type VisualSessionUI } from "@/games/flag-pie/game-kit";
import { buildRadarTargets, countrySuggestions, evaluateRadarGuess, RADAR_GUESS_LIMIT, radarDirection, radarLabel, type RadarWarmth } from "./generator";
import { RadarMap } from "./radar-map";

interface RadarGuess { country: Country; distanceKm: number; bearing: number | null; warmth: RadarWarmth }
/** Badge with the arrow, and the same colour for the arrow on the map. */
const WARMTH: Record<RadarWarmth, { badge: string; arrow: string; share: number }> = {
  cold: { badge: "bg-sky-800 text-white", arrow: "text-sky-800", share: 0.12 },
  cool: { badge: "bg-cyan-700 text-white", arrow: "text-cyan-700", share: 0.32 },
  warm: { badge: "bg-amber-400 text-slate-950", arrow: "text-amber-500", share: 0.55 },
  hot: { badge: "bg-orange-600 text-white", arrow: "text-orange-600", share: 0.78 },
  burning: { badge: "bg-rose-600 text-white", arrow: "text-rose-600", share: 0.94 },
};

function RadarRoundView({ answer, session, handlers }: { answer: Country; session: VisualSessionUI; handlers: VisualPlayHandlers }) {
  const { t, locale } = useT();
  const [guesses, setGuesses] = useState<RadarGuess[]>([]);
  const guessesRef = useRef<RadarGuess[]>([]);
  const closedRef = useRef(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Country | null>(null);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const noteId = useId();
  const limit = RADAR_GUESS_LIMIT[handlers.difficulty];
  const revealed = Boolean(session.answer);
  const guessed = useMemo(() => new Set(guesses.map((guess) => guess.country.cca3)), [guesses]);
  const suggestions = useMemo(() => selected ? [] : countrySuggestions(query, guessed, locale), [query, guessed, locale, selected]);
  const highlighted = suggestions[Math.min(active, Math.max(0, suggestions.length - 1))];

  /** On touch screens focus opens the keyboard, which would hide the clue the player just earned. */
  function focusSearch() {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) inputRef.current?.focus();
    else inputRef.current?.blur();
  }

  function makeGuess(country: Country) {
    if (revealed || closedRef.current || !country.latlng || !answer.latlng) return;
    if (guessesRef.current.some((guess) => guess.country.cca3 === country.cca3)) {
      setNotice(t("countryradar.alreadyGuessed"));
      return;
    }
    const result = evaluateRadarGuess(answer, country, guessesRef.current.map((guess) => guess.country.cca3), handlers.difficulty);
    if (!result) return;
    const guess = { country, distanceKm: result.distanceKm, bearing: result.bearing, warmth: result.warmth };
    const next = [...guessesRef.current, guess];
    guessesRef.current = next;
    setGuesses(next);
    setQuery("");
    setSelected(null);
    setActive(0);
    setNotice(null);
    if (result.outcome !== "continue") {
      closedRef.current = true;
      session.commit(result.correct, result.points);
    } else focusSearch();
  }

  function selectOnMap(country: Country) {
    if (guessed.has(country.cca3)) { setNotice(t("countryradar.alreadyGuessed")); return; }
    setSelected(country);
    setQuery(countryName(country, locale));
    setNotice(null);
    focusSearch();
  }

  const de = locale === "de";
  const left = Math.max(0, limit - guesses.length);
  const arrows = useMemo<MapArrow[]>(() => guesses.flatMap((guess) => (guess.bearing != null && guess.country.ccn3 && guess.country.latlng
    ? [{ ccn3: String(guess.country.ccn3), lat: guess.country.latlng[0], lng: guess.country.latlng[1], bearing: guess.bearing, className: WARMTH[guess.warmth].arrow }] : [])), [guesses]);
  const lastGuess = guesses.at(-1);

  return (
    <div className="map-stage">
      <div className="area-head text-center lg:text-left">
        <h2 className="text-balance font-display text-[22px] font-bold leading-tight lg:text-3xl">{t("countryradar.prompt")}</h2>
        <p id={noteId} className="mt-0.5 text-sm leading-snug text-muted-foreground">
          {revealed ? null : guesses.length === 0
            ? (de ? "Rate ein Land. Der Pfeil weist dir den Weg." : "Guess a country. The arrow shows the way.")
            : (de ? `Noch ${left} ${left === 1 ? "Tipp" : "Tipps"}` : `${left} ${left === 1 ? "guess" : "guesses"} left`)}
          {handlers.difficulty === "easy" && !revealed && <span className="ml-1.5 font-semibold text-foreground">{t("countryradar.continentClue", { continent: t(`scope.${answer.region}`) })}</span>}
        </p>
      </div>

      <div className="area-map map-sea">
        <RadarMap guesses={guesses} arrows={revealed ? [] : arrows} answer={answer} revealed={revealed} onSelect={selectOnMap} selected={revealed ? null : selected} onGuess={makeGuess} />
      </div>

      <div className="area-panel flex flex-col gap-2.5">
        {!revealed && <form onSubmit={(event) => { event.preventDefault(); if (selected ?? highlighted) makeGuess((selected ?? highlighted)!); }} className="relative">
          <label className="sr-only" htmlFor={`radar-search-${listId}`}>{t("countryradar.searchLabel")}</label>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-4 h-5 w-5 text-muted-foreground" aria-hidden />
              <input ref={inputRef} id={`radar-search-${listId}`} role="combobox" aria-autocomplete="list" aria-expanded={suggestions.length > 0}
                aria-controls={listId} aria-describedby={noteId} aria-activedescendant={highlighted ? `${listId}-${highlighted.cca3}` : undefined}
                value={query} placeholder={t("countryradar.searchPlaceholder")} autoComplete="off" autoCorrect="off" autoCapitalize="words" enterKeyHint="go" spellCheck={false}
                onChange={(event) => { setQuery(event.target.value); setSelected(null); setActive(0); setNotice(null); }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") { event.preventDefault(); setActive((value) => (value + 1) % Math.max(1, suggestions.length)); }
                  if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => (value - 1 + suggestions.length) % Math.max(1, suggestions.length)); }
                  if (event.key === "Escape") { setQuery(""); setSelected(null); }
                }}
                className="h-13 w-full rounded-2xl border-2 border-border bg-card pl-11 pr-3 text-base font-semibold outline-none placeholder:font-normal focus:border-primary" />
            </div>
            <Button type="submit" size="lg" className="h-13 shrink-0 rounded-2xl px-5" disabled={!selected && !highlighted}><Target className="hidden h-4 w-4 min-[420px]:block" aria-hidden />{t("countryradar.guess")}</Button>
          </div>
          {/* Opens upwards on a phone: the keyboard covers what is below the field. */}
          {suggestions.length > 0 && <div id={listId} role="listbox" aria-label={t("countryradar.suggestions")} className="absolute inset-x-0 bottom-full z-40 mb-1.5 flex max-h-64 flex-col-reverse overflow-y-auto rounded-2xl bg-card shadow-2xl ring-1 ring-border lg:bottom-auto lg:top-full lg:mb-0 lg:mt-1.5 lg:max-h-80 lg:flex-col">
            {suggestions.map((country, index) => <button key={country.cca3} id={`${listId}-${country.cca3}`} role="option" aria-selected={highlighted?.cca3 === country.cca3}
              type="button" onClick={() => makeGuess(country)} onMouseEnter={() => setActive(index)} className={cn("flex min-h-12 w-full shrink-0 items-center gap-3 px-4 py-2 text-left text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary", highlighted?.cca3 === country.cca3 ? "bg-primary/12" : "hover:bg-muted")}>
              <FlagImage code={country.flag} className="w-8 shrink-0 rounded-[4px]" /><span className="min-w-0 flex-1">{countryName(country, locale)}</span>
            </button>)}
          </div>}
          {query && !selected && suggestions.length === 0 && <p role="status" className="mt-2 text-xs text-muted-foreground">{t("countryradar.noMatches")}</p>}
          {notice && <p role="status" className="mt-2 text-xs font-semibold text-amber-800 dark:text-amber-200">{notice}</p>}
        </form>}

        {revealed && (
          <RoundFeedback session={session} practice={handlers.practice} answerLabel={countryName(answer, locale)} flag={answer.flag}
            picked={!session.answer?.correct && lastGuess ? { label: `${countryName(lastGuess.country, locale)}, ${formatNumber(lastGuess.distanceKm, locale)} km`, flag: lastGuess.country.flag } : undefined}>
            {session.answer?.correct && <p>{de ? `Gefunden mit ${guesses.length} von ${limit} Tipps.` : `Found with ${guesses.length} of ${limit} guesses.`}</p>}
            {getFlagPolicyNote(answer.flag, locale) && <p>{getFlagPolicyNote(answer.flag, locale)}</p>}
          </RoundFeedback>
        )}

        {guesses.length > 0 && (
          <ol reversed aria-label={t("countryradar.history")} aria-live="polite" aria-relevant="additions" className="space-y-1.5">
            {/* Newest clue first, right below the map. */}
            {guesses.map((guess, index) => ({ guess, index })).reverse().map(({ guess, index }) => {
              const correct = guess.country.cca3 === answer.cca3;
              const previous = guesses[index - 1];
              const trend = previous ? guess.distanceKm < previous.distanceKm - 1 ? "warmer" : guess.distanceKm > previous.distanceKm + 1 ? "colder" : "same" : null;
              const look = WARMTH[guess.warmth];
              return (
                <li key={guess.country.cca3} className={cn("flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-sm ring-1 ring-inset ring-border/60", index === guesses.length - 1 && "dock-in")}>
                  <FlagImage code={guess.country.flag} className="w-9 shrink-0 rounded-[4px]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold leading-tight">{countryName(guess.country, locale)}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span aria-hidden className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full origin-left rounded-full", correct ? "bg-success" : look.badge)} style={{ transform: `scaleX(${correct ? 1 : look.share})` }} /></span>
                      <span className="text-xs text-muted-foreground">{t(correct ? "countryradar.found" : `countryradar.warmth.${guess.warmth}`)}{!correct && trend && trend !== "same" ? `, ${t(`countryradar.${trend}`)}` : ""}</span>
                    </div>
                  </div>
                  <span className="font-display text-lg font-bold tabular-nums">{formatNumber(guess.distanceKm, locale)} km</span>
                  {correct ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success text-white dark:text-emerald-950"><Check className="h-5 w-5" strokeWidth={3} aria-label={t("countryradar.found")} /></span>
                    : guess.bearing != null && (
                      <span role="img" className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", look.badge)} aria-label={t("countryradar.bearingLabel", { direction: t(`countryradar.direction.${radarDirection(guess.bearing)}`), n: Math.round(guess.bearing) })} title={radarLabel(radarDirection(guess.bearing), locale)}>
                        <ArrowUp className="h-6 w-6" strokeWidth={2.6} style={{ transform: `rotate(${guess.bearing}deg)` }} aria-hidden />
                      </span>
                    )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

export function CountryRadarGame(handlers: VisualPlayHandlers) {
  const { locale } = useT();
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const all = useMemo(() => buildRadarTargets(handlers.difficulty, handlers.roundCount, seed), [handlers.difficulty, handlers.roundCount, seed]);
  const targets = usePracticeRounds(all, (country) => country.cca3);
  const hits = useMemo(() => targets.map((country) => country.cca3), [targets]);
  const session = useVisualSession({
    ...handlers, mode: "type", total: targets.length, hits,
    describe: (index) => ({ key: targets[index].cca3, answer: countryName(targets[index], locale), flag: targets[index].flag }),
  });
  const answer = targets[session.index];
  return <VisualGameFrame gameId="country-radar" session={session} handlers={handlers}>
    {answer && <RadarRoundView key={answer.cca3} answer={answer} session={session} handlers={handlers} />}
  </VisualGameFrame>;
}

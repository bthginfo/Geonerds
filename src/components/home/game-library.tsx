"use client";

import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { GAMES, getGame, type GameConfig } from "@/games/registry";
import { getGameCategories } from "@/games/categories";
import type { Season } from "@/lib/season";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { GameTile, mosaicSpan, type GameTileMeta } from "./game-tile";
import { Swipe } from "./shelf";

const SHORT: Record<string, { de: string; en: string }> = {
  season: { de: "Festlich", en: "Festive" }, new: { de: "Neu", en: "New" },
  flags: { de: "Flaggen", en: "Flags" }, puzzles: { de: "Rätsel", en: "Puzzles" }, maps: { de: "Karten", en: "Maps" },
  logic: { de: "Logik", en: "Logic" }, knowledge: { de: "Wissen", en: "Knowledge" },
};

/** All games by theme, with search and a filter that stays in reach while scrolling. */
export function GameLibrary({ now, festivals, metaFor }: { now: number | null; festivals: readonly Season[]; metaFor: (game: GameConfig) => GameTileMeta }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const root = useRef<HTMLElement>(null);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const categories = useMemo(() => getGameCategories(now, GAMES, festivals), [now, festivals]);
  const active = categories.some((group) => group.id === category) ? category : "all";
  const needle = query.trim().toLocaleLowerCase(locale);
  const sections = useMemo(() => categories.filter((group) => (active === "all" ? needle || group.id !== "season" : group.id === active)).map((group) => ({
    ...group,
    entries: group.games.map((id) => getGame(id)).filter((game): game is GameConfig => Boolean(game)
      && `${t(`games.${game!.id}.name`)} ${t(`games.${game!.id}.short`)} ${group.name[locale]}`.toLocaleLowerCase(locale).includes(needle)),
  })).filter((group) => group.entries.length > 0), [categories, active, needle, t, locale]);
  const count = sections.reduce((sum, group) => sum + group.entries.length, 0);

  function pick(id: string) {
    setCategory(id);
    // Filtering far down the page would otherwise leave the visitor below the results.
    if (root.current && root.current.getBoundingClientRect().top < 0) window.scrollTo({ top: root.current.getBoundingClientRect().top + window.scrollY - 76, behavior: "instant" });
  }

  return (
    <section ref={root} id="games" aria-labelledby="game-library-title" className="min-w-0 scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="game-library-title" className="font-display text-2xl font-bold leading-tight">{de ? "Alle Spiele" : "All games"}</h2>
        <div className="relative w-full sm:w-80">
          <label htmlFor="game-search" className="sr-only">{de ? "Spiele suchen" : "Search games"}</label>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted-foreground" />
          <input id="game-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={de ? "Spiel oder Thema suchen" : "Search games or topics"} autoComplete="off" className="h-12 w-full rounded-2xl bg-card pl-11 pr-12 text-base text-foreground outline-none ring-1 ring-inset ring-border placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden" />
          {query && <button type="button" onClick={() => { setQuery(""); document.getElementById("game-search")?.focus(); }} aria-label={de ? "Suche leeren" : "Clear search"} className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground"><X aria-hidden="true" className="h-4 w-4" /></button>}
        </div>
      </div>
      <div className="library-filter -mx-4 mt-2 sm:-mx-5">
        <div className="geo-category-scroll flex overflow-x-auto px-3 py-1.5 sm:px-4" role="group" aria-label={de ? "Spielthemen filtern" : "Filter game topics"}>
          {[{ id: "all", name: { de: "Alle", en: "All" } }, ...categories].map((group) => (
            <button key={group.id} type="button" aria-label={group.name[locale]} aria-pressed={active === group.id} onClick={() => pick(group.id)} className="group flex min-h-11 shrink-0 items-center px-1 focus-visible:outline-none">
              <span className={cn("inline-flex min-h-9 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-primary", active === group.id ? "bg-foreground text-background" : "text-muted-foreground group-hover:bg-muted group-hover:text-foreground")}>{SHORT[group.id]?.[locale] ?? group.name[locale]}</span>
            </button>
          ))}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">{t(count === 1 ? "home.gamesFound.one" : "home.gamesFound.other", { n: count })}</p>
      <div className="mt-5 space-y-10">
        {sections.map((group) => {
          // The overview stays short: on a phone every theme is one row to swipe, and the many recent games are one everywhere.
          const overview = active === "all" && !needle;
          const row = overview && group.id === "new" && group.entries.length > 4;
          const tiles = group.entries.map((game, index) => {
            const span = row || needle ? "" : mosaicSpan(index, group.entries.length);
            return <GameTile key={game.id} game={game} meta={{ ...metaFor(game), isNew: group.id !== "new" && metaFor(game).isNew }} sizes={span ? "(min-width: 768px) 560px, 94vw" : undefined} className={cn(overview && "w-[44%] shrink-0 snap-start", row ? "sm:w-[30%] lg:w-[23.2%]" : overview && "sm:w-auto", span)} />;
          });
          return (
            <section key={group.id} id={group.id === "new" ? "new-games" : undefined} aria-labelledby={`category-${group.id}`} className="scroll-mt-36">
              <div className="flex items-baseline justify-between gap-3">
                <h3 id={`category-${group.id}`} className="font-display text-xl font-bold leading-tight">{group.name[locale]}</h3>
                {overview && group.entries.length > 2 && <button type="button" onClick={() => pick(group.id)} className={cn("-my-3 min-h-11 shrink-0 text-sm font-semibold text-primary hover:underline", !row && "sm:hidden")}>{de ? `Alle ${group.entries.length} zeigen` : `Show all ${group.entries.length}`}</button>}
              </div>
              <p className="mb-3.5 mt-0.5 text-sm leading-relaxed text-muted-foreground">{group.description[locale]}</p>
              {row ? <Swipe className="sm:-mx-5 sm:flex sm:overflow-x-auto sm:px-5 sm:pt-1 lg:gap-5">{tiles}</Swipe>
                : overview ? <Swipe className="sm:grid-cols-2 sm:gap-y-6 md:grid-cols-4 lg:gap-x-5">{tiles}</Swipe>
                  : <div className="grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 lg:gap-x-5">{tiles}</div>}
            </section>
          );
        })}
        {sections.length === 0 && (
          <div className="px-5 py-12 text-center">
            <h3 className="font-display text-xl font-bold">{de ? "Kein passendes Spiel gefunden" : "No matching games"}</h3>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{de ? "Versuche ein anderes Wort oder öffne wieder alle Themen." : "Try another word, or bring every topic back."}</p>
            <Button variant="secondary" className="mt-5" onClick={() => { setQuery(""); setCategory("all"); }}>{de ? "Alle Spiele zeigen" : "Show all games"}</Button>
          </div>
        )}
      </div>
    </section>
  );
}

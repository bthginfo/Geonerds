"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { GameFeature, GameRow, type GameTileMeta } from "@/components/home/game-tile";
import { Shelf } from "@/components/home/shelf";
import { SEASON_CATEGORIES } from "@/games/categories";
import { getGame, type GameConfig } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import type { Season } from "@/lib/season";
import { cn } from "@/lib/utils";
import { festivalStory, untilWhen } from "./festival-words";

const EasterCustom = dynamic(() => import("./easter-custom").then((m) => m.EasterCustom), { ssr: false, loading: () => <div aria-hidden className="min-h-80 rounded-3xl bg-card" /> });

/** The calendar with today's door goes first until Christmas Eve, otherwise the festival that sets the look. */
const inOrder = (festivals: readonly Season[], today: Date): Season[] =>
  festivals.includes("advent") && today.getDate() <= 24 ? ["advent", ...festivals.filter((season) => season !== "advent")] : [...festivals];

/** One game large, beside it what is being celebrated and the games of the other festivals that are on. */
export function FestShelf({ festivals, metaFor, above }: { festivals: readonly Season[]; metaFor: (game: GameConfig) => GameTileMeta; above?: React.ReactNode }) {
  const { locale } = useT();
  const de = locale === "de";
  const [today] = useState(() => new Date());
  const order = inOrder(festivals, today), lead = order[0];
  const [first, ...rest] = order.flatMap((season) => SEASON_CATEGORIES[season].games.map((id) => ({ season, game: getGame(id)! })));
  const several = festivals.length > 1, name = (season: Season) => SEASON_CATEGORIES[season].name[locale];
  const story = festivalStory(lead, today, locale), feast = lead === "holiday" ? (de ? "Weihnachten" : "Christmas") : name(lead);
  const door = lead === "advent" && today.getMonth() === 11 && today.getDate() <= 24 ? today.getDate() : null;
  return (
    <Shelf id="season-title" title={several ? (de ? "Gerade gefeiert" : "Celebrated right now") : name(lead)} action={several ? undefined : untilWhen(lead, today, locale)}>
      {above}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] lg:gap-5">
        <GameFeature
          game={first.game} meta={metaFor(first.game)} sizes="(min-width: 1024px) 700px, 94vw" className="aspect-[16/11] sm:aspect-auto sm:min-h-80 lg:min-h-100 [&_img]:object-top"
          cta={door ? (de ? `Türchen ${door} öffnen` : `Open door ${door}`) : de ? "Jetzt spielen" : "Play now"} note={several ? untilWhen(lead, today, locale) : undefined}
        />
        <div className="flex min-w-0 flex-col gap-3 *:rounded-3xl *:bg-card lg:gap-5">
          {lead === "easter" ? <EasterCustom className="flex-1" /> : story && (
            <section aria-labelledby="story-title" className="flex flex-1 flex-col p-4 max-lg:order-last sm:p-5">
              <h3 id="story-title" className="font-display text-xl font-bold leading-[1.15]">{several ? feast : de ? "Was wird gefeiert?" : "What is being celebrated?"}</h3>
              <p className="mt-1.5 text-pretty text-[15px] leading-relaxed text-muted-foreground">{story}</p>
              {rest.length === 0 && <div aria-hidden data-fest={lead} className="fest-scene max-lg:hidden" />}
            </section>
          )}
          {rest.length > 0 && (
            <ul className={cn("grid content-start gap-0.5 p-2.5 sm:p-3 sm:max-lg:grid-cols-2", !story && lead !== "easter" && "flex-1")}>
              {rest.map(({ season, game }) => <li key={game.id} className="min-w-0"><GameRow game={game} meta={metaFor(game)} line={season === lead ? undefined : `${name(season)}, ${untilWhen(season, today, locale).replace(/^./, (letter) => letter.toLowerCase())}`} className="px-1.5" /></li>)}
            </ul>
          )}
        </div>
      </div>
    </Shelf>
  );
}

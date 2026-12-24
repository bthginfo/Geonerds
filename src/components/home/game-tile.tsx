"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Flame, Trophy } from "lucide-react";
import type { GameConfig } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { cn, formatNumber } from "@/lib/utils";
import { GameArt } from "./game-art";

export interface GameTileMeta {
  best?: number;
  isNew?: boolean;
  solvedToday?: boolean;
  streak?: number;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

function Marks({ meta, className }: { meta: GameTileMeta; className?: string }) {
  const { locale } = useT();
  const de = locale === "de";
  if (!meta.best && !meta.streak && !meta.solvedToday) return null;
  return (
    <span className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold tabular-nums text-muted-foreground", className)}>
      {meta.solvedToday && <span className="inline-flex items-center gap-1 text-success"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />{de ? "Heute gelöst" : "Solved today"}</span>}
      {!!meta.best && !meta.solvedToday && <span className="inline-flex items-center gap-1"><Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden /><span className="sr-only">{de ? "Bestwert" : "Best"} </span>{formatNumber(meta.best, locale)}</span>}
      {!!meta.streak && <span className="inline-flex items-center gap-1 text-orange-700 dark:text-orange-300"><Flame className="h-3.5 w-3.5" aria-hidden />{meta.streak} {de ? (meta.streak === 1 ? "Tag" : "Tage") : meta.streak === 1 ? "day" : "days"}</span>}
    </span>
  );
}

/** One line about a game: its tagline where it has one. */
function useLine(id: string): string {
  const { t } = useT();
  const line = t(`games.${id}.tagline`);
  return line.startsWith("games.") ? t(`games.${id}.short`) : line;
}

/** The picture is the tile, name and line stand below it. Where the tile is wide, they move onto the picture. */
export function GameTile({ game, meta = {}, className, sizes, eager }: { game: GameConfig; meta?: GameTileMeta; className?: string; sizes?: string; eager?: boolean }) {
  const { t, locale } = useT();
  const pathname = usePathname();
  return (
    <Link href={localizedHref(`/play/${game.id}`, pathname)} className={cn("geo-tile group @container block min-w-0 rounded-2xl", FOCUS, className)}>
      <div className="relative flex h-full flex-col @min-[19rem]:min-h-52 @min-[19rem]:justify-end @min-[19rem]:overflow-hidden @min-[19rem]:rounded-3xl @min-[19rem]:text-white">
        <GameArt game={game} sizes={sizes} eager={eager} className="geo-cover aspect-[16/10] shrink-0 rounded-2xl @min-[19rem]:!absolute @min-[19rem]:inset-0 @min-[19rem]:aspect-auto @min-[19rem]:rounded-3xl" />
        <span aria-hidden className="absolute inset-x-0 bottom-0 hidden h-3/4 bg-gradient-to-t from-black/85 via-black/45 to-transparent @min-[19rem]:block" />
        {meta.isNew && <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold leading-4 text-slate-900 shadow-sm">{locale === "de" ? "Neu" : "New"}</span>}
        <div className="relative pt-2.5 @min-[19rem]:p-4 lg:@min-[19rem]:p-5">
          <h3 className="text-pretty font-display text-[17px] font-bold leading-[1.15] group-hover:text-primary @min-[19rem]:text-2xl @min-[19rem]:leading-[1.05] @min-[19rem]:group-hover:text-white">{t(`games.${game.id}.name`)}</h3>
          <p className="mt-1 text-pretty text-[13px] leading-snug text-muted-foreground @min-[19rem]:max-w-md @min-[19rem]:text-sm @min-[19rem]:text-white/90">{t(`games.${game.id}.short`)}</p>
          <Marks meta={meta} className="mt-1.5 @min-[19rem]:text-white/90 @min-[19rem]:[&_*]:text-inherit" />
        </div>
      </div>
    </Link>
  );
}

/** Spans that fill every row of a grid with two columns on a phone and four on a wide screen. */
export function mosaicSpan(index: number, count: number): string {
  const spans: string[] = [];
  if (index === 0 && count % 2 === 1) spans.push("max-md:col-span-2");
  if (count > 1) {
    const rest = count % 4;
    if (index === 0 && rest === 1) spans.push("md:col-span-2 md:row-span-2");
    if (index === 0 && rest === 3) spans.push("md:col-span-2");
    if (rest === 2 && (index === 0 || index === count - 1)) spans.push("md:col-span-2");
  }
  return spans.join(" ");
}

/** Wide picture with the name on it, for the one or two games a shelf wants to put forward. */
export function GameFeature({ game, meta = {}, className, sizes = "(min-width: 1024px) 560px, 94vw", cta, eager }: { game: GameConfig; meta?: GameTileMeta; className?: string; sizes?: string; cta?: string; eager?: boolean }) {
  const { t } = useT();
  const pathname = usePathname();
  return (
    <Link href={localizedHref(`/play/${game.id}`, pathname)} className={cn("geo-tile group relative flex min-w-0 flex-col justify-end overflow-hidden rounded-3xl text-white", FOCUS, className)}>
      <GameArt game={game} sizes={sizes} eager={eager} className="geo-cover !absolute inset-0" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
      <div className="relative p-4 sm:p-5">
        <h3 className="text-balance font-display text-2xl font-bold leading-[1.05] sm:text-3xl">{t(`games.${game.id}.name`)}</h3>
        <span className="mt-1 block max-w-md text-sm leading-snug text-white/90">{t(`games.${game.id}.short`)}</span>
        {(cta || !!meta.streak) && (
          <span className="mt-3 flex flex-wrap items-center gap-3">
            {cta && <span className="inline-flex min-h-10 items-center rounded-xl bg-white px-4 text-sm font-bold text-slate-900">{cta}</span>}
            {!!meta.streak && <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums"><Flame className="h-4 w-4 fill-[#ffcf3f] text-[#ffcf3f]" aria-hidden />{meta.streak}</span>}
          </span>
        )}
      </div>
    </Link>
  );
}

/** One line: small picture, name, state. For lists. */
export function GameRow({ game, meta = {}, className }: { game: GameConfig; meta?: GameTileMeta; className?: string }) {
  const { t, locale } = useT();
  const line = useLine(game.id);
  const pathname = usePathname();
  const de = locale === "de";
  return (
    <Link href={localizedHref(`/play/${game.id}`, pathname)} className={cn("group flex min-h-16 min-w-0 items-center gap-3 rounded-2xl py-1.5 pr-2 transition-colors hover:bg-primary/5", FOCUS, "focus-visible:outline-offset-0", className)}>
      <GameArt game={game} sizes="96px" className="h-13 w-21 shrink-0 rounded-xl" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-base font-bold leading-tight group-hover:text-primary">{t(`games.${game.id}.name`)}</span>
        <span className="mt-0.5 flex items-center gap-2.5 text-xs font-medium text-muted-foreground">
          <span className={cn("truncate", meta.solvedToday && "font-semibold text-success")}>{meta.solvedToday ? (de ? "Heute gelöst" : "Solved today") : line}</span>
          {!!meta.streak && <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold tabular-nums text-orange-700 dark:text-orange-300"><Flame className="h-3.5 w-3.5" aria-hidden />{meta.streak}</span>}
        </span>
      </span>
      {meta.solvedToday && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success text-white dark:text-background"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /></span>}
    </Link>
  );
}

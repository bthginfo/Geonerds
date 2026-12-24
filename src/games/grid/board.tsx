"use client";

import { useRef } from "react";
import { ArrowDown, ArrowUp, Coins, Globe2, Languages, Map as MapIcon, Mountain, Ruler, Share2, Users, Waves, type LucideIcon } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { breakable, clueLabel, clueParts, type ClueIcon } from "./clues";
import type { GridConstraint, GridPuzzle } from "./generator";

const ICONS: Record<ClueIcon, LucideIcon> = {
  globe: Globe2, map: MapIcon, coast: Waves, inland: Mountain, north: ArrowUp, south: ArrowDown, people: Users, area: Ruler, links: Share2, speech: Languages, money: Coins,
};

export function ClueBox({ clue, on = false, className }: { clue: GridConstraint; on?: boolean; className?: string }) {
  const { locale } = useT();
  const { icon, flag, main, sub, subFirst } = clueParts(clue, locale), Icon = icon && ICONS[icon];
  const small = sub && <span className={cn("block text-[11px] font-semibold leading-[1.1] lg:text-[13px]", subFirst ? "mb-0.5" : "mt-0.5 lg:mt-1", on ? "text-primary-foreground/85" : "text-muted-foreground")}>{sub}</span>;
  return (
    <div className={cn("flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center transition-colors lg:gap-1.5 lg:rounded-2xl", on ? "bg-primary text-primary-foreground" : "bg-primary/10 text-foreground", className)}>
      {flag ? <FlagImage code={flag} className="w-6 shrink-0 rounded-[3px] lg:w-9" /> : Icon && <Icon className={cn("h-4.5 w-4.5 shrink-0 lg:h-6 lg:w-6", !on && "text-primary")} aria-hidden />}
      <span className="sr-only">{clueLabel(clue, locale)}</span>
      <span aria-hidden lang={locale} className="w-full">
        {subFirst && small}
        <span className="block break-words font-display text-[15px] font-bold leading-none lg:text-xl lg:leading-none">{main}</span>
        {!subFirst && small}
      </span>
    </div>
  );
}

/** Three by three: every cell belongs to the clue of its row and the clue of its column. */
export function GridBoard({ puzzle, answers, examples, left, selected, latest, wrong, over, onSelect, className }: {
  puzzle: GridPuzzle;
  answers: Readonly<Record<number, string>>;
  /** Possible answers for the open cells once the lives are gone. */
  examples: Readonly<Record<number, string>>;
  /** How many countries still fit. */
  left: (index: number) => number;
  selected: number | null;
  latest: number | null;
  wrong: { index: number; id: number } | null;
  over: boolean;
  onSelect: (index: number) => void;
  className?: string;
}) {
  const { locale } = useT();
  const de = locale === "de";
  const board = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={board} role="group" aria-label={de ? "Raster aus drei Zeilen und drei Spalten" : "Grid of three rows and three columns"}
      className={cn("grid min-h-0 grid-cols-[minmax(4.9rem,0.95fr)_repeat(3,minmax(0,1fr))] grid-rows-[minmax(4rem,0.62fr)_repeat(3,minmax(3.6rem,1fr))] gap-1.5 lg:gap-2.5", className)}
      onKeyDown={(event) => {
        const from = Number((event.target as HTMLElement).dataset.cell), step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
        if (!step || Number.isNaN(from)) return;
        event.preventDefault();
        const row = Math.max(0, Math.min(2, Math.floor(from / 3) + step[0])), column = Math.max(0, Math.min(2, (from % 3) + step[1]));
        board.current?.querySelector<HTMLElement>(`[data-cell="${row * 3 + column}"]`)?.focus({ preventScroll: true });
      }}
    >
      <span aria-hidden />
      {puzzle.columns.map((clue, column) => <ClueBox key={clue.id} clue={clue} on={selected !== null && selected % 3 === column} />)}
      {puzzle.rows.map((clue, row) => [
        <ClueBox key={clue.id} clue={clue} on={selected !== null && Math.floor(selected / 3) === row} />,
        ...[0, 1, 2].map((column) => {
          const index = row * 3 + column, code = answers[index] ?? examples[index], country = code ? getCountryByCca3(code) : undefined, solved = !!answers[index], count = left(index);
          const place = `${clueLabel(clue, locale)}, ${clueLabel(puzzle.columns[column], locale)}`;
          return (
            <button
              key={index} type="button" data-cell={index} aria-disabled={over || solved || undefined} aria-pressed={!over && !solved ? selected === index : undefined}
              aria-label={`${place}: ${country ? `${countryName(country, locale)}${solved ? "" : de ? ", mögliche Lösung" : ", possible answer"}` : de ? `leer, ${count} ${count === 1 ? "Land passt" : "Länder passen"}` : `empty, ${count} ${count === 1 ? "country fits" : "countries fit"}`}`}
              onClick={() => { if (!over && !solved) onSelect(index); }}
              className={cn("relative min-w-0 overflow-hidden rounded-xl text-center transition-[border-color,background-color,transform] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:rounded-2xl",
                country ? cn("bg-card shadow-[0_2px_8px_-3px_oklch(0.2_0.02_255/.4)]", solved ? latest === index && "tile-pop" : "border-2 border-dashed border-muted-foreground/45")
                  : cn("grid place-items-center border-2 border-dashed border-primary/35 bg-card/60 hover:border-primary active:scale-[.97]", selected === index && "border-solid border-primary bg-primary/15", wrong?.index === index && "animate-shake border-danger"))}
            >
              {country ? (
                <span className="absolute inset-0 flex flex-col">
                  <FlagImage code={country.flag} rounded={false} className={cn("max-h-[62%] min-h-0 w-full shrink", !solved && "opacity-55")} />
                  <span lang={locale} className="grid min-h-0 flex-1 place-items-center px-1 text-[12px] font-bold leading-[1.05] lg:text-base lg:leading-[1.1]"><span className="w-full min-w-0 hyphens-auto break-words">{breakable(countryName(country, locale))}</span></span>
                </span>
              ) : (
                <span key={wrong?.index === index ? wrong.id : "open"} className="text-muted-foreground">
                  <span className={cn("block font-display text-[22px] font-bold leading-none lg:text-3xl lg:leading-none", selected === index ? "text-primary" : "text-foreground/65")}>{count}</span>
                  <span className="block text-[11px] font-semibold leading-tight lg:text-[13px]">{de ? "möglich" : "possible"}</span>
                </span>
              )}
            </button>
          );
        }),
      ])}
    </div>
  );
}

/** Phone, while searching: the two clues in question and where the cell lies in the grid. */
export function FocusCard({ puzzle, answers, index }: { puzzle: GridPuzzle; answers: Readonly<Record<number, string>>; index: number }) {
  return (
    <div className="grid h-[4.9rem] shrink-0 grid-cols-[4.9rem_1fr_1fr] gap-1.5">
      <div aria-hidden className="grid grid-cols-3 grid-rows-3 gap-[3px] rounded-xl bg-muted p-1.5">
        {puzzle.cells.map((_, cell) => {
          const country = getCountryByCca3(answers[cell] ?? "");
          return <span key={cell} className={cn("overflow-hidden rounded-[3px]", cell === index ? "bg-primary" : "bg-card")}>{country && <FlagImage code={country.flag} rounded={false} className="h-full w-full object-cover" />}</span>;
        })}
      </div>
      <ClueBox clue={puzzle.rows[Math.floor(index / 3)]} on />
      <ClueBox clue={puzzle.columns[index % 3]} on />
    </div>
  );
}

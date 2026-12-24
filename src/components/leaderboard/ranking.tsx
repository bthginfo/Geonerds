"use client";

import { useState } from "react";
import Link from "next/link";
import { Crown } from "lucide-react";
import { getGame } from "@/games/registry";
import { CoverArt } from "@/components/home/game-art";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

export interface RankEntry {
  key: string;
  rank: number;
  name: string;
  href?: string;
  detail?: string;
  value: string;
  own?: boolean;
  /** Shows the picture of this game. */
  game?: string;
}

const STEP = 20;
const BLOCKS = ["order-2 h-28 bg-amber-300 text-amber-950 sm:h-36", "order-1 h-20 bg-slate-300 text-slate-900 sm:h-24", "order-3 h-14 bg-[#e3a774] text-[#3d1d04] sm:h-16"];

/** The best three on steps, everybody else as a list that opens in portions. */
export function Ranking({ entries, label, podium = true, unit }: { entries: RankEntry[]; label: string; podium?: boolean; unit?: string }) {
  const { locale } = useT();
  const de = locale === "de";
  const [shown, setShown] = useState(STEP);
  const top = podium && entries.length >= 3 && entries[0].rank === 1 ? entries.slice(0, 3) : [];
  const rest = entries.slice(top.length);
  const own = entries.find((entry) => entry.own);
  return (
    <div>
      {top.length > 0 && (
        <ol aria-label={de ? "Die ersten drei" : "The top three"} className="mx-auto grid max-w-xl grid-cols-3 items-end gap-2 sm:gap-3">
          {top.map((entry, index) => (
            <li key={entry.key} className={cn("flex min-w-0 flex-col items-center text-center", BLOCKS[index].split(" ")[0])}>
              {index === 0 && <Crown className="mb-1 h-7 w-7 fill-amber-300 text-amber-600 dark:text-amber-400" aria-hidden />}
              <Name entry={entry} className="line-clamp-2 w-full text-[15px] leading-tight sm:text-lg" />
              {entry.detail && <span className="mt-0.5 line-clamp-2 w-full text-xs leading-snug text-muted-foreground">{entry.detail}</span>}
              <span className="mt-1 font-display text-xl font-bold leading-none tabular-nums sm:text-2xl">{entry.value}</span>
              {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
              <span className={cn("mt-2 grid w-full place-items-center rounded-t-2xl font-display text-4xl font-bold leading-none sm:text-5xl", BLOCKS[index].split(" ").slice(1).join(" "))}><span className="sr-only">{de ? "Platz" : "Rank"} </span>{entry.rank}</span>
            </li>
          ))}
        </ol>
      )}
      {own && own.rank > 3 && <p className={cn("rounded-2xl bg-primary/10 px-4 py-3 text-center text-sm font-semibold", top.length > 0 ? "mt-4" : "mb-3")}>{de ? `Dein bester Platz: ${own.rank}` : `Your best rank: ${own.rank}`}</p>}
      {rest.length > 0 && (
        <ol aria-label={label} className={cn("divide-y divide-border/60 overflow-hidden bg-card ring-1 ring-inset ring-border/60", top.length > 0 && !(own && own.rank > 3) ? "rounded-b-3xl rounded-t-lg" : "mt-3 rounded-3xl", !top.length && "mt-0")}>
          {rest.slice(0, shown).map((entry) => (
            <li key={entry.key} className={cn("flex min-h-16 min-w-0 items-center gap-3 px-3 py-2 sm:px-4", entry.own && "bg-primary/10")}>
              <span className="w-8 shrink-0 text-center font-display text-lg font-bold tabular-nums text-muted-foreground"><span className="sr-only">{de ? "Platz" : "Rank"} </span>{entry.rank}</span>
              {entry.game && <CoverArt id={entry.game} gradient={getGame(entry.game)?.gradient} sizes="80px" className="h-11 w-[4.4rem] shrink-0 rounded-lg" />}
              <span className="min-w-0 flex-1">
                <Name entry={entry} className="block truncate text-[15px]" />
                {entry.detail && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{entry.detail}</span>}
              </span>
              <span className="shrink-0 text-right font-display text-lg font-bold tabular-nums">{entry.value}</span>
            </li>
          ))}
        </ol>
      )}
      {rest.length > shown && <div className="mt-4 text-center"><Button variant="secondary" onClick={() => setShown((value) => value + STEP)}>{de ? "Mehr anzeigen" : "Show more"}</Button></div>}
    </div>
  );
}

function Name({ entry, className }: { entry: RankEntry; className?: string }) {
  const { locale } = useT();
  return (
    <span className={cn("break-words font-semibold", className)}>
      {entry.href ? <Link href={entry.href} className="rounded hover:text-primary hover:underline">{entry.name}</Link> : entry.name}
      {entry.own && <span className="ml-1.5 inline-block rounded-md bg-primary px-1.5 text-xs font-semibold leading-5 text-primary-foreground">{locale === "de" ? "Du" : "You"}</span>}
    </span>
  );
}

/** What a board says instead of a list. */
export function BoardNote({ title, children, busy = false }: { title?: string; children?: React.ReactNode; busy?: boolean }) {
  return (
    <div role={busy ? "status" : undefined} className="rounded-3xl bg-card px-5 py-10 text-center ring-1 ring-inset ring-border/60">
      {title && <h2 className="font-display text-xl font-bold leading-tight">{title}</h2>}
      <div className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

/** Rows without content, the same height as the real ones. */
export function BoardSkeleton() {
  const { locale } = useT();
  return (
    <div role="status" aria-label={locale === "de" ? "Bestenliste wird geladen" : "Loading the leaderboard"} className="overflow-hidden rounded-3xl bg-card ring-1 ring-inset ring-border/60">
      {Array.from({ length: 8 }, (_, index) => <div key={index} className="flex h-16 items-center gap-4 border-b border-border/60 px-5 last:border-0"><span className="h-5 w-5 rounded-md bg-muted" /><span className="h-4 flex-1 rounded-full bg-muted" style={{ maxWidth: `${62 - (index % 4) * 9}%` }} /><span className="ml-auto h-5 w-14 rounded-md bg-muted" /></div>)}
    </div>
  );
}

export function Pager({ page, more, onPage }: { page: number; more: boolean; onPage: (page: number) => void }) {
  const { t, locale } = useT();
  if (page === 0 && !more) return null;
  return (
    <nav aria-label={locale === "de" ? "Seiten der Bestenliste" : "Leaderboard pages"} className="mt-5 flex items-center justify-between gap-2">
      <Button variant="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>{t("leaderboard.prev")}</Button>
      <span className="text-sm tabular-nums text-muted-foreground">{t("leaderboard.page", { n: page + 1 })}</span>
      <Button variant="secondary" disabled={!more} onClick={() => onPage(page + 1)}>{t("leaderboard.next")}</Button>
    </nav>
  );
}

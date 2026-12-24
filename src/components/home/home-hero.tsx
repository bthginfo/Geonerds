"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dices, Play } from "lucide-react";
import { PERMANENT_GAMES } from "@/games/registry";
import { HeroSky } from "@/components/season/hero-sky";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { levelFromXp } from "@/lib/level";
import { cn, formatNumber } from "@/lib/utils";
import type { GameId } from "@/lib/types";
import { WarmUpFrame } from "./warm-up-frame";

const WarmUp = dynamic(() => import("./warm-up").then((module) => module.WarmUp), { ssr: false, loading: WarmUpFrame });

export function HomeHero({ greeting, puzzle, allSolved, points, onSurprise }: { greeting: string | null; puzzle: GameId; allSolved: boolean; points: number; onSurprise: () => void }) {
  const { locale } = useT();
  const de = locale === "de";
  const pathname = usePathname();
  const level = levelFromXp(points);
  return (
    <section aria-labelledby="home-title" className="geo-hero relative -mx-4 -mt-5 mb-10 overflow-hidden rounded-b-[32px] px-4 pb-6 pt-5 text-white sm:mx-0 sm:mt-0 sm:rounded-[32px] sm:p-8 lg:px-10 lg:py-8">
      <HeroSky />
      <div className="home-hero relative">
        <div className="area-copy min-w-0">
          {greeting && <p className="mb-1 text-[15px] font-semibold text-white/90">{greeting}</p>}
          {/* One line on every phone, so that the four answers stay above the navigation. */}
          <h1 id="home-title" className={cn(de ? "text-[min(2.15rem,8.8vw)]" : "text-[min(2.15rem,7.05vw)]", "text-balance font-display font-bold leading-[1.02] sm:text-5xl lg:text-[3.6rem]")}>{de ? "Die Welt spielend kennen." : "Play your way around the world."}</h1>
          <p className="mt-4 hidden max-w-md text-base leading-relaxed text-white/90 lg:block">{intro(de)}</p>
        </div>
        <div className="area-cta flex min-w-0 flex-wrap gap-2.5">
          <Link href={localizedHref(`/play/${puzzle}`, pathname)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-white px-4 text-[15px] font-bold text-slate-900 shadow-lg shadow-black/10 transition-colors hover:bg-[#fff4cf] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:flex-none">
            <Play className="h-4 w-4 fill-current" aria-hidden />
            {allSolved ? (de ? "Nochmal rätseln" : "Replay a puzzle") : de ? <span>Tagesrätsel<span className="hidden sm:inline"> spielen</span></span> : <span><span className="hidden sm:inline">Play today&apos;s puzzle</span><span className="sm:hidden">Today&apos;s puzzle</span></span>}
          </Link>
          <button type="button" onClick={onSurprise} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-white/15 px-4 text-[15px] font-bold text-white ring-1 ring-inset ring-white/35 transition-colors hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:flex-none">
            <Dices className="h-[18px] w-[18px]" aria-hidden />{de ? "Überrasch mich" : "Surprise me"}
          </button>
        </div>
        <WarmUp />
        <div className={cn("area-foot min-w-0", points === 0 && "lg:hidden")}>
          {points === 0 ? <p className="max-w-md text-[15px] leading-relaxed text-white/90">{intro(de)}</p> : (
            <Link href="/profile" className="block max-w-sm rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              <span className="flex items-baseline justify-between gap-3 text-sm"><span className="font-bold">{de ? "Stufe" : "Level"} {level.level}</span><span className="tabular-nums text-white/80">{de ? `noch ${formatNumber(level.levelSpan - level.intoLevel, locale)} Punkte bis Stufe ${level.level + 1}` : `${formatNumber(level.levelSpan - level.intoLevel, locale)} points to level ${level.level + 1}`}</span></span>
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/20"><span className="block h-full origin-left rounded-full bg-[#ffcf3f]" style={{ transform: `scaleX(${Math.max(0.02, level.progress)})` }} /></span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

const intro = (de: boolean) => (de
  ? `${PERMANENT_GAMES.length} Geografie-Spiele mit Flaggen, Karten, Wörtern und Logik. Jeden Tag warten neue Rätsel.`
  : `${PERMANENT_GAMES.length} geography games with flags, maps, words and logic. New puzzles every day.`);

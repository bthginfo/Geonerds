"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Award, Check, ChevronDown } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { useProgression } from "@/store/progression";
import { dailyMissions, recentActivity, weeklyMission, type Mission } from "@/lib/progression";
import { useDex } from "@/store/dex";
import { MASTER_GAMES, MASTER_TOTAL, dexGameCount, dexRawHits, dexStateOf } from "@/lib/dex-state";
import { COUNTRIES, countryName } from "@/data/countries";
import { cn, formatNumber } from "@/lib/utils";
import { useAllRuns } from "@/hooks/use-scores";
import { visibleBadges, badgeName, badgeProgress, computeStats } from "@/lib/badges";
import { FlagImage } from "@/components/flag-image";

function Bar({ value, className }: { value: number; className?: string }) {
  return <span className={cn("block h-2 overflow-hidden rounded-full bg-muted", className)}><span className="block h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${Math.max(0, Math.min(1, value))})` }} /></span>;
}

/** Missions of the day, the last seven days, and what is nearly within reach. */
export function FieldJournal() {
  const { t, locale } = useT();
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const progression = useProgression();
  const hits = useDex((state) => state.hits);
  const { runs } = useAllRuns();
  const de = locale === "de";
  const daily = dailyMissions(progression);
  const weekly = weeklyMission(progression);
  const activity = recentActivity(progression);
  const most = Math.max(4, ...activity.map((day) => day.runs));
  const closest = COUNTRIES
    .filter((country) => dexStateOf(hits[country.cca3]) !== "locked" && dexStateOf(hits[country.cca3]) !== "mastered")
    .map((country) => ({ country, score: dexRawHits(hits[country.cca3]), games: dexGameCount(hits[country.cca3]) }))
    .sort((a, b) => (Math.min(b.score / MASTER_TOTAL, b.games / MASTER_GAMES) - Math.min(a.score / MASTER_TOTAL, a.games / MASTER_GAMES)))[0];
  const stats = computeStats(runs ?? [], hits, progression);
  const nextBadge = visibleBadges(stats).map((badge) => ({ badge, progress: badgeProgress(badge, stats) }))
    .filter((item) => !item.badge.earned(stats) && item.progress && item.progress.target > 0)
    .sort((a, b) => (b.progress!.current / b.progress!.target) - (a.progress!.current / a.progress!.target) || a.badge.id.localeCompare(b.badge.id))[0];
  const done = daily.filter((mission) => mission.complete).length;
  const label = (mission: Mission) => mission.id === "daily-variety" ? (de ? "Spiele zwei verschiedene Spiele" : "Play two different games")
    : mission.id === "daily-answers" ? (de ? "Beantworte zehn Fragen richtig" : "Answer ten questions right")
      : mission.id === "daily-strategy" ? (de ? `Löse ${t("games.grid.name")} oder ${t("games.minesweeper.name")}` : `Solve ${t("games.grid.name")} or ${t("games.minesweeper.name")}`)
        : mission.id === weekly.id ? (de ? "Diese Woche verschiedene Spiele" : "Different games this week") : (de ? "Schließe drei Runden ab" : "Finish three runs");

  return (
    <section aria-labelledby="journal-title" className="rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="journal-title" className="font-display text-xl font-bold leading-tight">{de ? "Dein Feldjournal" : "Your field journal"}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{done === daily.length ? (de ? "Alle Missionen von heute geschafft" : "All of today's missions done") : de ? `${done} von ${daily.length} Missionen heute geschafft` : `${done} of ${daily.length} missions done today`}</p>
        </div>
        <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded((value) => !value)} aria-label={expanded ? (de ? "Journal schließen" : "Close journal") : (de ? "Journal öffnen" : "Open journal")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground lg:hidden">
          <ChevronDown aria-hidden="true" className={cn("h-5 w-5 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
        </button>
      </div>
      <div id={contentId} className={cn("mt-5 grid gap-7 lg:grid-cols-[1.15fr_1fr_1fr] lg:gap-10", !expanded && "max-lg:hidden")}>
        <div>
          <h3 className="text-sm font-semibold">{de ? "Missionen" : "Missions"}</h3>
          <ul className="mt-3 space-y-3">
            {[...daily, weekly].map((mission) => (
              <li key={mission.id} className="flex items-center gap-3 text-sm">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full", mission.complete ? "bg-success text-white dark:text-background" : "ring-2 ring-inset ring-border")}>{mission.complete && <Check aria-label={de ? "Geschafft" : "Done"} className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                <span className={cn("min-w-0 flex-1 leading-snug", mission.complete && "text-muted-foreground")}>{label(mission)}</span>
                <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">{Math.min(mission.current, mission.target)}/{mission.target}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">{de ? "Runden der letzten 7 Tage" : "Runs in the last 7 days"}</h3>
          <ul className="mt-3 flex h-28 items-end gap-2">
            {activity.map((day, index) => {
              const date = new Date(`${day.key}T12:00:00`);
              return (
                <li key={day.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" aria-label={`${date.toLocaleDateString(locale, { weekday: "long" })}: ${day.runs}`}>
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground" aria-hidden>{day.runs || ""}</span>
                  <span className={cn("w-full max-w-8 rounded-md", day.runs > 0 ? "bg-primary" : "bg-muted")} style={{ height: `${Math.max(6, (day.runs / most) * 62)}%` }} />
                  <span className={cn("text-xs", index === activity.length - 1 ? "font-bold" : "text-muted-foreground")} aria-hidden>{date.toLocaleDateString(locale, { weekday: "short" }).slice(0, 2)}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">{de ? "Bald geschafft" : "Nearly there"}</h3>
          <div className="mt-3 space-y-4">
            {nextBadge && (
              <Link href="/badges" className="group block text-sm">
                <span className="flex items-center gap-2.5"><Award aria-hidden="true" className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" /><span className="min-w-0 flex-1 font-semibold group-hover:text-primary">{badgeName(nextBadge.badge, locale)}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatNumber(nextBadge.progress!.current, locale)}/{formatNumber(nextBadge.progress!.target, locale)}</span></span>
                <Bar value={nextBadge.progress!.current / nextBadge.progress!.target} className="mt-2" />
              </Link>
            )}
            {closest && (
              <Link href="/collection" className="group block text-sm">
                <span className="flex items-center gap-2.5"><FlagImage code={closest.country.flag} alt="" className="w-5 shrink-0" rounded={false} /><span className="min-w-0 flex-1 font-semibold group-hover:text-primary">{de ? `${countryName(closest.country, locale)} meistern` : `Master ${countryName(closest.country, locale)}`}</span><span className="shrink-0 tabular-nums text-muted-foreground">{Math.min(closest.score, MASTER_TOTAL)}/{MASTER_TOTAL}</span></span>
                <Bar value={Math.min(closest.score / MASTER_TOTAL, closest.games / MASTER_GAMES)} className="mt-2" />
              </Link>
            )}
            {!nextBadge && !closest && <p className="text-sm leading-relaxed text-muted-foreground">{de ? "Spiel eine Runde, dann steht hier, was als Nächstes in Reichweite ist." : "Play a run, and what is within reach will show up here."}</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { PageHead } from "@/components/layout/page-head";
import { Medal, TIER_NAMES, TIER_ORDER } from "@/components/profile/medal";
import { Modal } from "@/components/ui/modal";
import { useCommunityRewards } from "@/hooks/use-community-rewards";
import { useAllRuns } from "@/hooks/use-scores";
import { useT } from "@/i18n/I18nProvider";
import { badgeCategory, badgeDesc, badgeName, badgeProgress, badgeTier, computeStats, visibleBadges, type Badge, type BadgeCategory } from "@/lib/badges";
import type { Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { useDex } from "@/store/dex";
import { useProgression } from "@/store/progression";

const GROUPS: { id: BadgeCategory; en: string; de: string }[] = [
  { id: "journey", en: "Your journey", de: "Deine Reise" },
  { id: "games", en: "Individual games", de: "Einzelne Spiele" },
  { id: "challenge", en: "Streaks and perfect runs", de: "Serien und perfekte Runden" },
  { id: "collection", en: "Country collection", de: "Länder-Sammlung" },
];
const FEW = 6;

interface Entry { badge: Badge; earned: boolean; current: number; target: number; share: number }

const amount = (entry: Entry, locale: Locale) => `${formatNumber(Math.floor(entry.current), locale)} ${locale === "de" ? "von" : "of"} ${formatNumber(entry.target, locale)}`;

export default function BadgesPage() {
  const { t, locale } = useT();
  const de = locale === "de";
  const { runs } = useAllRuns();
  const dexHits = useDex((store) => store.hits);
  const progression = useProgression();
  const community = useCommunityRewards();
  const [open, setOpen] = useState<BadgeCategory[]>([]);
  const [selected, setSelected] = useState<Entry | null>(null);

  const entries = useMemo<Entry[]>(() => {
    const stats = computeStats(runs ?? [], dexHits, progression, community.badgeIds);
    return visibleBadges(stats).map((badge) => {
      const progress = badgeProgress(badge, stats) ?? { current: 0, target: 1 };
      return { badge, earned: badge.earned(stats), ...progress, share: progress.target > 0 ? progress.current / progress.target : 0 };
    }).sort((a, b) => Number(b.earned) - Number(a.earned)
      || (a.earned ? TIER_ORDER[badgeTier(b.badge)] - TIER_ORDER[badgeTier(a.badge)] : b.share - a.share || a.target - b.target)
      || badgeName(a.badge, locale).localeCompare(badgeName(b.badge, locale), locale));
  }, [runs, dexHits, progression, community.badgeIds, locale]);
  const earned = entries.filter((entry) => entry.earned).length;
  // One badge per group, so the goals do not all come from the same ladder.
  const next = GROUPS.flatMap((group) => entries.filter((entry) => !entry.earned && entry.target > 1 && badgeCategory(entry.badge) === group.id).slice(0, 1)).sort((a, b) => b.share - a.share).slice(0, 3);

  return (
    <div className="geo-page flex-1">
      <PageHead
        back={{ href: "/profile", label: t("nav.profile") }} title={t("badges.title")}
        text={earned === 0 ? t("badges.empty") : de ? `${earned} von ${entries.length} Medaillen hängen schon an deiner Wand.` : `${earned} of ${entries.length} medals are already on your wall.`}
      />

      {next.length > 0 && (
        <section className="mt-7" aria-labelledby="next-title">
          <h2 id="next-title" className="geo-section-title">{de ? "Deine nächsten Ziele" : "Your next goals"}</h2>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {next.map((entry) => (
              <li key={entry.badge.id} className="flex min-w-0 items-center gap-4 rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60">
                <Medal badge={entry.badge} earned={false} progress={entry.share} />
                <div className="min-w-0">
                  <h3 className="font-semibold leading-snug">{badgeName(entry.badge, locale)}</h3>
                  <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{badgeDesc(entry.badge, locale)}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums">{amount(entry, locale)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {GROUPS.map((group) => {
        const list = entries.filter((entry) => badgeCategory(entry.badge) === group.id);
        const all = open.includes(group.id);
        return (
          <section key={group.id} className="mt-10" aria-labelledby={`group-${group.id}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`group-${group.id}`} className="geo-section-title">{group[locale]}</h2>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{list.filter((entry) => entry.earned).length} {de ? "von" : "of"} {list.length}</span>
            </div>
            <ul className="mt-4 grid grid-cols-3 gap-x-2 gap-y-5 sm:grid-cols-4 md:grid-cols-6">
              {(all ? list : list.slice(0, FEW)).map((entry) => (
                <li key={entry.badge.id} className="min-w-0">
                  <button type="button" onClick={() => setSelected(entry)} className="flex w-full flex-col items-center rounded-2xl px-1 py-2 text-center transition-colors hover:bg-card">
                    <Medal badge={entry.badge} earned={entry.earned} progress={entry.share} className="h-[4.5rem] w-[4.5rem]" />
                    <span className={cn("mt-2 line-clamp-2 w-full break-words text-[13px] font-semibold leading-tight", !entry.earned && "text-muted-foreground")}>{badgeName(entry.badge, locale)}</span>
                    <span className="sr-only">{entry.earned ? (de ? "erreicht" : "earned") : amount(entry, locale)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {list.length > FEW && <button type="button" aria-expanded={all} onClick={() => setOpen((current) => all ? current.filter((id) => id !== group.id) : [...current, group.id])} className="mt-3 min-h-11 rounded-lg text-sm font-semibold text-primary hover:underline">{all ? (de ? "Weniger zeigen" : "Show fewer") : de ? `Alle ${list.length} zeigen` : `Show all ${list.length}`}</button>}
          </section>
        );
      })}

      {selected && (
        <Modal open onClose={() => setSelected(null)} title={badgeName(selected.badge, locale)}>
          <div className="flex flex-col items-center pb-2 text-center">
            <Medal badge={selected.badge} earned={selected.earned} progress={selected.share} className="h-36 w-36" />
            <p className="mt-5 text-base leading-relaxed">{badgeDesc(selected.badge, locale)}</p>
            <p className={cn("mt-2 inline-flex items-center gap-1.5 text-sm font-semibold", selected.earned ? "text-success" : "text-muted-foreground")}>
              {selected.earned ? <><Check className="h-4 w-4" aria-hidden />{de ? "Erreicht" : "Earned"}, {TIER_NAMES[badgeTier(selected.badge)][locale]}</> : <>{TIER_NAMES[badgeTier(selected.badge)][locale]}, {selected.target > 1 ? amount(selected, locale) : (de ? "noch offen" : "still open")}</>}
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}

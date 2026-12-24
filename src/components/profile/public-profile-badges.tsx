"use client";

import { useId, useState } from "react";
import { BADGES, badgeDesc, badgeName, badgeTier, type Badge } from "@/lib/badges";
import { CONTRIBUTOR_BADGE_ID, GAME_CREATOR_BADGE_ID } from "@/lib/community-rewards";
import type { Locale } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Medal, TIER_NAMES, TIER_ORDER } from "./medal";

const COMMUNITY_AWARDS = new Set<string>([CONTRIBUTOR_BADGE_ID, GAME_CREATOR_BADGE_ID]);
/** Presentation only: the supplied account IDs, never viewer progress, decide what is shown. */
export function publicBadgeDefinitions(badgeIds: readonly string[], locale: Locale): Badge[] {
  const supplied = new Set(badgeIds);
  return BADGES.filter((badge) => supplied.has(badge.id)).sort((a, b) =>
    Number(COMMUNITY_AWARDS.has(b.id)) - Number(COMMUNITY_AWARDS.has(a.id))
    || TIER_ORDER[badgeTier(b)] - TIER_ORDER[badgeTier(a)]
    || badgeName(a, locale).localeCompare(badgeName(b, locale), locale)
  );
}

export function publicBadgeDescription(badge: Badge, profileName: string, locale: Locale): string {
  if (badge.id === CONTRIBUTOR_BADGE_ID) return locale === "de" ? `Eine Idee von ${profileName} hat GeoNerds verbessert und unsere Community bereichert.` : `${profileName} helped improve GeoNerds with a community idea.`;
  if (badge.id === GAME_CREATOR_BADGE_ID) return locale === "de" ? `Eine Community-Idee von ${profileName} wurde zu einem GeoNerds-Spiel.` : `${profileName}'s community idea became a GeoNerds game.`;
  return badgeDesc(badge, locale);
}

export function PublicProfileBadges({ profileName, badgeIds, locale }: { profileName: string; badgeIds: readonly string[]; locale: Locale }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const badges = publicBadgeDefinitions(badgeIds, locale);
  const shown = expanded ? badges : badges.slice(0, 6);

  return (
    <section aria-labelledby={`${id}-title`} className="mt-8 min-w-0">
      <h2 id={`${id}-title`} className="geo-section-title">{locale === "de" ? "Verdiente Abzeichen" : "Earned badges"} <span className="font-normal tabular-nums text-muted-foreground">{badges.length}</span></h2>
      {badges.length ? (
        <ul id={`${id}-list`} className="mt-4 grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2">
          {shown.map((badge) => (
            <li key={`earned-badge:${badge.id}`} className="flex min-w-0 items-center gap-3">
              <Medal badge={badge} className="h-14 w-14" />
              <div className="min-w-0">
                <h3 className="break-words font-semibold leading-snug [overflow-wrap:anywhere]">{badgeName(badge, locale)}<span className="sr-only">, {TIER_NAMES[badgeTier(badge)][locale]}</span></h3>
                <p className="mt-0.5 break-words text-sm leading-snug text-muted-foreground [overflow-wrap:anywhere]">{publicBadgeDescription(badge, profileName, locale)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{locale === "de" ? "Noch keine öffentlichen Abzeichen für dieses Konto sichtbar." : "No public badges are visible for this account yet."}</p>}
      {badges.length > 6 && <Button type="button" variant="secondary" aria-expanded={expanded} aria-controls={`${id}-list`} onClick={() => setExpanded((value) => !value)} className="mt-4 h-auto min-h-11 max-w-full px-4 py-2 text-sm"><span className="whitespace-normal">{expanded ? (locale === "de" ? "Weniger anzeigen" : "Show fewer") : (locale === "de" ? `Alle ${badges.length} Abzeichen anzeigen` : `Show all ${badges.length} badges`)}</span></Button>}
      <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">{locale === "de" ? "Hier zählt, was im Konto gespeichert ist. Erfolge, die nur auf einem Gerät liegen, können fehlen." : "This shows what is saved to the account. Achievements stored only on a device may be missing."}</p>
    </section>
  );
}

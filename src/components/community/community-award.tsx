"use client";

import Link from "next/link";
import { Medal } from "@/components/profile/medal";
import { useT } from "@/i18n/I18nProvider";
import { BADGES } from "@/lib/badges";
import { CONTRIBUTOR_BADGE_ID, GAME_CREATOR_BADGE_ID } from "@/lib/community-rewards";

/** Thanks for an idea that became part of GeoNerds. */
export function CommunityAwards({ badgeIds }: { badgeIds: readonly string[] }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const awards = [
    { id: GAME_CREATOR_BADGE_ID, title: t("community.creatorTitle"), text: t("community.creatorDesc"), href: "/play/adastra", action: t("adastra.play") },
    {
      id: CONTRIBUTOR_BADGE_ID, title: "Contributor", href: "/challenges", action: de ? "Zu den Duellen" : "Go to duels",
      text: de ? "Deine Idee hat GeoNerds verändert. Dank dir können GeoNerds jetzt Menschen aus der ganzen Community herausfordern, nicht nur ihre Freunde." : "Your idea changed GeoNerds. Thanks to you, GeoNerds can now challenge people across the whole community, not just their friends.",
    },
  ].filter((award) => badgeIds.includes(award.id));
  if (!awards.length) return null;
  return (
    <ul className="mt-4 grid gap-4 md:grid-cols-2">
      {awards.map((award) => (
        <li key={award.id} className="flex min-w-0 items-start gap-4 rounded-3xl bg-amber-100 p-4 text-amber-950 dark:bg-amber-400/15 dark:text-amber-50 sm:p-5">
          <Medal badge={BADGES.find((badge) => badge.id === award.id)!} />
          <div className="min-w-0"><h2 className="font-display text-xl font-bold leading-tight">{award.title}</h2><p className="mt-1 text-sm leading-relaxed">{award.text}</p><Link href={award.href} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{award.action}</Link></div>
        </li>
      ))}
    </ul>
  );
}

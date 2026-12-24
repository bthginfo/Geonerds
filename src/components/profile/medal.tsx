import type { Badge, BadgeTier } from "@/lib/badges";
import { badgeTier } from "@/lib/badges";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

export const TIER_NAMES: Record<BadgeTier, Record<Locale, string>> = {
  bronze: { en: "Bronze", de: "Bronze" }, silver: { en: "Silver", de: "Silber" },
  gold: { en: "Gold", de: "Gold" }, mythic: { en: "Mythic", de: "Mythisch" },
};
export const TIER_ORDER: Record<BadgeTier, number> = { bronze: 0, silver: 1, gold: 2, mythic: 3 };

/** The rim of a medal: plain for bronze, more and sharper teeth for every tier above. */
function rim(teeth: number, depth: number, sharp: number) {
  const points = Array.from({ length: 180 }, (_, i) => {
    const angle = (i / 180) * Math.PI * 2 - Math.PI / 2;
    const wave = teeth ? Math.abs(Math.cos((angle * teeth) / 2)) ** sharp : 1;
    const radius = 30 - depth * (1 - wave);
    return `${(32 + Math.cos(angle) * radius).toFixed(2)} ${(32 + Math.sin(angle) * radius).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}
const RIMS: Record<BadgeTier, string> = { bronze: rim(0, 0, 1), silver: rim(10, 3, .7), gold: rim(12, 6, 1), mythic: rim(16, 8, 1.4) };
const COLOURS: Record<BadgeTier, { rim: string; face: string; ink: string }> = {
  bronze: { rim: "fill-[#b8703c]", face: "fill-[#e8b184]", ink: "text-[#4a2408]" },
  silver: { rim: "fill-[#8c9bb0]", face: "fill-[#dfe6ef]", ink: "text-[#26344a]" },
  gold: { rim: "fill-[#e39a0b]", face: "fill-[#ffd75e]", ink: "text-[#4d2a02]" },
  mythic: { rim: "fill-[#6a3fd1]", face: "fill-[#c3adff]", ink: "text-[#2b1266]" },
};

/** The level on a medal that gets finer with every ten levels or so. */
export function LevelMedal({ level, className }: { level: number; className?: string }) {
  const tier: BadgeTier = level >= 40 ? "mythic" : level >= 20 ? "gold" : level >= 10 ? "silver" : "bronze";
  return (
    <span className={cn("relative inline-grid h-24 w-24 shrink-0 place-items-center", className)} aria-hidden>
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full"><path d={RIMS[tier]} className={COLOURS[tier].rim} /><circle cx="32" cy="32" r="21" className={COLOURS[tier].face} /></svg>
      <span className={cn("relative font-display text-4xl font-bold leading-none tabular-nums", COLOURS[tier].ink)}>{level}</span>
    </span>
  );
}

/** A badge as a medal. Not earned yet: an empty blank whose rim fills with the progress. */
export function Medal({ badge, earned = true, progress = 0, className }: { badge: Badge; earned?: boolean; progress?: number; className?: string }) {
  const tier = badgeTier(badge), colours = COLOURS[tier], Icon = badge.icon;
  return (
    <span className={cn("relative inline-grid h-16 w-16 shrink-0 place-items-center", className)} aria-hidden>
      <svg viewBox="0 0 64 64" className="absolute inset-0 h-full w-full">
        {earned ? <><path d={RIMS[tier]} className={colours.rim} /><circle cx="32" cy="32" r="20" className={colours.face} /></> : (
          <>
            <circle cx="32" cy="32" r="28" className="fill-muted" />
            {progress > 0 && <circle cx="32" cy="32" r="28" fill="none" className="stroke-primary" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.max(2, progress * 100)} 100`} transform="rotate(-90 32 32)" />}
          </>
        )}
      </svg>
      <Icon className={cn("relative h-[38%] w-[38%]", earned ? colours.ink : "text-muted-foreground")} />
    </span>
  );
}

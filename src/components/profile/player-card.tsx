import { useT } from "@/i18n/I18nProvider";
import { levelFromXp, rankName } from "@/lib/level";
import { formatNumber } from "@/lib/utils";
import { LevelMedal } from "./medal";

/** Meridians and parallels of a globe that rises out of the corner of the card. */
function GlobeLines() {
  return (
    <svg viewBox="0 0 400 400" className="pointer-events-none absolute -bottom-40 -right-24 h-[30rem] w-[30rem] text-white/15 sm:-right-10" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <g transform="rotate(-20 200 200)">
        <circle cx="200" cy="200" r="190" />
        {[38, 78, 116, 150, 176].map((rx) => <ellipse key={rx} cx="200" cy="200" rx={rx} ry="190" />)}
        <path d="M200 10V390" />
        {[-150, -100, -50, 0, 50, 100, 150].map((y) => { const half = Math.sqrt(190 ** 2 - y ** 2); return <path key={y} d={`M${200 - half} ${200 + y}H${200 + half}`} />; })}
      </g>
    </svg>
  );
}

/** Name, rank, level and the numbers that matter: the head of every profile. */
export function PlayerCard({ name, as: Name = "h2", xp, stats }: { name: string; as?: "h1" | "h2"; xp: number; stats: { label: string; value: string }[] }) {
  const { locale } = useT();
  const de = locale === "de";
  const level = levelFromXp(xp);
  const percent = Math.round(level.progress * 100);
  const missing = formatNumber(Math.max(0, level.levelSpan - level.intoLevel), locale);
  return (
    <section aria-label={name} className="player-card relative isolate overflow-hidden rounded-[28px] p-5 text-white sm:p-7">
      <GlobeLines />
      <div className="relative flex min-w-0 items-center gap-4 sm:gap-6">
        <LevelMedal level={level.level} className="-ml-1 h-[5.5rem] w-[5.5rem] sm:h-28 sm:w-28" />
        <div className="min-w-0 flex-1">
          <Name className="break-words font-display text-3xl font-bold leading-none [overflow-wrap:anywhere] sm:text-4xl">{name}</Name>
          <p className="mt-1.5 text-[15px] text-white/85">{rankName(level.rank, locale)}, Level {level.level}{level.prestige > 0 && (de ? `, Prestige ${level.prestige}` : `, prestige ${level.prestige}`)}</p>
          <div role="progressbar" aria-label={de ? "Fortschritt zum nächsten Level" : "Progress to the next level"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-2.5 max-w-sm overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-amber-300" style={{ width: `${percent}%` }} /></div>
          <p className="mt-1.5 text-[13px] tabular-nums text-white/85">{level.level >= 50 ? (de ? `Noch ${missing} Punkte bis zum nächsten Prestige-Stern` : `${missing} points to the next prestige star`) : de ? `Noch ${missing} Punkte bis Level ${level.level + 1}` : `${missing} points to level ${level.level + 1}`}</p>
        </div>
      </div>
      <dl className="relative mt-6 grid grid-cols-3 gap-x-4 gap-y-4 border-t border-white/20 pt-5 sm:flex sm:gap-x-12">
        {stats.map((stat) => <div key={stat.label} className="flex min-w-0 flex-col-reverse justify-end"><dt className="text-[13px] leading-snug text-white/80">{stat.label}</dt><dd className="font-display text-2xl font-bold leading-tight tabular-nums sm:text-3xl">{stat.value}</dd></div>)}
      </dl>
    </section>
  );
}

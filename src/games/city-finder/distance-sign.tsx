import { Check, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { cn } from "@/lib/utils";
import { SIGN_BLUE } from "./country-map";

/**
 * A motorway sign: a place and how far it is. The place is where the player has
 * to go; the distance stays open until the pin is set. Long names shrink to one line, so the
 * map below never changes its size.
 */
export function DistanceSign({ name, place, flag, value, unit, className }: {
  name: string;
  /** Second line: the country, or the region when two places share a name. */
  place: string;
  flag: string;
  value: string;
  unit: string;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("rounded-2xl p-[3px] text-white shadow-[0_10px_22px_-14px_oklch(0.2_0.05_255/.8)] [--sign:1.65rem] lg:[--sign:2.75rem]", className)} style={{ background: SIGN_BLUE }}>
      <div className="flex h-14 items-center gap-3 rounded-[13px] border-2 border-white px-3 lg:h-28 lg:gap-4 lg:px-5">
        <div className="@container min-w-0 flex-1">
          <p className="whitespace-nowrap font-display font-bold leading-none" style={{ fontSize: `min(var(--sign), ${(100 / Math.max(3, name.length * 0.53)).toFixed(2)}cqw)` }}>{name}</p>
          <div className="mt-1 flex items-center gap-1.5 lg:mt-2.5 lg:gap-2">
            <FlagImage code={flag} rounded={false} className="h-3 w-auto shrink-0 rounded-[2px] lg:h-4.5" />
            <p className="truncate font-display text-[13px] font-semibold leading-none lg:text-lg">{place}</p>
          </div>
        </div>
        <p className="shrink-0 whitespace-nowrap font-display text-[1.65rem] font-bold leading-none tabular-nums lg:text-[2.4rem]">{value}<span className="ml-1 text-[0.62em]">{unit}</span></p>
      </div>
    </div>
  );
}

export interface BoardRow { key: string; name: string; value: string; good: boolean }

/** The distance board: every city so far and how far off its pin was. */
export function DistanceBoard({ rows, label, good, bad }: { rows: readonly BoardRow[]; label: string; good: string; bad: string }) {
  return (
    <div className="rounded-2xl p-[3px] text-white" style={{ background: SIGN_BLUE }}>
      <ol aria-label={label} className="rounded-[13px] border-2 border-white px-4 py-2">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-2.5 py-1 font-display text-lg font-semibold leading-tight">
            <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full", row.good ? "bg-white text-[#0b57a3]" : "border-2 border-white/70 text-white")}>
              {row.good ? <Check className="h-3.5 w-3.5" strokeWidth={3.5} aria-label={good} /> : <X className="h-3 w-3" strokeWidth={3.5} aria-label={bad} />}
            </span>
            <span className="min-w-0 flex-1 break-words">{row.name}</span>
            <span className="shrink-0 tabular-nums">{row.value}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

import { cn } from "@/lib/utils";
import type { SolsticeDay } from "./sun";

/**
 * A leaf from a tear-off calendar. On hard it stands where the globe would be,
 * so that nobody misses it when June turns into December for once. The question
 * next to it says the same in words.
 */
export function DateLeaf({ day, month, large = false }: { day: SolsticeDay; month: string; large?: boolean }) {
  return (
    <div aria-hidden className={cn("shrink-0 overflow-hidden rounded-xl bg-[#fffdf6] text-center text-[#26336d] shadow-[0_3px_10px_-3px_rgba(24,30,82,.5)] ring-1 ring-[#26336d]/12", large ? "w-32" : "w-17")}>
      <div className={cn("flex items-center justify-evenly", large ? "h-7" : "h-4", day === "june" ? "bg-[#ffc933]" : "bg-[#3f63c9]")}>
        {[0, 1].map((hole) => <span key={hole} className={cn("rounded-full bg-[#fffdf6]", large ? "h-3 w-3" : "h-1.75 w-1.75")} />)}
      </div>
      <div className={cn("font-display font-bold leading-none", large ? "pt-2.5 text-[64px]" : "pt-1 text-[30px]")}>21</div>
      <div className={cn("font-semibold leading-tight", large ? "pb-3 pt-1 text-base" : "pb-1 text-xs")}>{month}</div>
    </div>
  );
}

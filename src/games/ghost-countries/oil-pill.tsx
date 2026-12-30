import { Droplet } from "lucide-react";
import { cn } from "@/lib/utils";

/** What is left in the lantern, in the place where other games show their lives. */
export function OilPill({ left, most, label }: { left: number; most: number; label: string }) {
  return (
    // Five drops take no more room than three, or the bar would need a second line in the last round.
    <div role="img" aria-label={label} className={cn("order-2 flex min-h-7 items-center rounded-full px-1", most > 3 ? "-space-x-1 max-[374px]:-space-x-[3.5px] max-[374px]:px-0 sm:space-x-0" : "gap-0.5")}>
      {Array.from({ length: most }, (_, i) => (
        <Droplet key={i} aria-hidden className={cn("transition-[transform,color] duration-300 motion-reduce:transition-none sm:h-5 sm:w-5", most > 3 ? "h-3.5 w-3.5 max-[374px]:h-3 max-[374px]:w-3" : "h-4 w-4", i < left ? "fill-amber-300 text-amber-300" : "scale-75 text-muted-foreground/45")} />
      ))}
    </div>
  );
}

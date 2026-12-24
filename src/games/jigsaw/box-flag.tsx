import { FlagImage } from "@/components/flag-image";
import ratios from "@/data/flag-ratios.json";
import { cn } from "@/lib/utils";

const RATIOS = ratios as Record<string, number>;

/** A flag at its true proportions inside a box of fixed size, so Nepal does not make its row higher than the others. */
export function BoxFlag({ code, width, height, className, alt = "" }: { code: string; width: number; height: number; className?: string; alt?: string }) {
  return (
    <span className="grid shrink-0 place-items-center" style={{ width, height }}>
      <FlagImage code={code} alt={alt} rounded={false} className={cn("rounded-[4px]", className)} style={{ width: Math.min(width, height * (RATIOS[code] ?? 1.5)) }} />
    </span>
  );
}

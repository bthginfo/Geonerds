import { cn } from "@/lib/utils";

/** A titled part of a page. */
export function Shelf({ id, title, action, children, className }: { id: string; title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn("min-w-0", className)}>
      <div className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 id={id} className="font-display text-2xl font-bold leading-tight">{title}</h2>
        {action && <div className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Swipes sideways on a phone and reaches both screen edges there; a plain grid from tablets on. */
export function Swipe({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("geo-shelf -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:overflow-visible sm:px-0", className)}>{children}</div>;
}

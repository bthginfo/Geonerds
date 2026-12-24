import { cn } from "@/lib/utils";

/** The moving part of a switch; the button around it carries the role and the state. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", on ? "bg-primary" : "bg-input")}>
      <span className={cn("inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none", on ? "translate-x-5" : "translate-x-0")} />
    </span>
  );
}

/** A whole row that switches one thing on and off. */
export function SwitchRow({ label, hint, on, onChange, className }: { label: React.ReactNode; hint?: React.ReactNode; on: boolean; onChange: (on: boolean) => void; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={cn("flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary", className)}>
      <span className="min-w-0"><span className="block text-sm font-semibold leading-snug">{label}</span>{hint && <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{hint}</span>}</span>
      <SwitchTrack on={on} />
    </button>
  );
}

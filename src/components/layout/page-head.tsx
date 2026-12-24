import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Title of an ordinary page, with an optional way back and one action beside it. */
export function PageHead({ title, text, back, action, className }: {
  title: React.ReactNode;
  text?: React.ReactNode;
  back?: { href: string; label: string };
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("min-w-0", className)}>
      {back && <Link href={back.href} className="-ml-1.5 mb-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" aria-hidden />{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 break-words font-display text-4xl font-bold leading-none sm:text-5xl">{title}</h1>
        {action}
      </div>
      {text && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">{text}</p>}
    </header>
  );
}

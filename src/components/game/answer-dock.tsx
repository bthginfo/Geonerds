"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import type { Country } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";
import { useSettings } from "@/store/settings";
import { cn, formatNumber } from "@/lib/utils";
import { LocatorGlobe } from "./locator-globe";

const QUICK_MS = 1000;

/**
 * What happened, the right answer, where it is and the way on. It sits at the
 * lower edge of the screen, so nothing has to scroll after an answer.
 */
export function AnswerDock({ good, title, answer, flag, picked, place, points, streak = 0, last = false, onNext, nextLabel, children, className }: {
  good: boolean;
  /** Replaces "Correct!" and "Wrong". */
  title?: string;
  /** The right answer in words. */
  answer?: string;
  flag?: string;
  /** What the player chose instead. */
  picked?: { label: string; flag?: string };
  /** Turns the small globe to this country. */
  place?: Pick<Country, "ccn3" | "latlng"> | null;
  points?: number;
  streak?: number;
  last?: boolean;
  onNext: () => void;
  nextLabel?: string;
  /** Facts and notes. */
  children?: React.ReactNode;
  className?: string;
}) {
  const { t, locale } = useT();
  const de = locale === "de";
  const quickNext = useSettings((state) => state.quickNext);
  const nextRef = useRef<HTMLButtonElement>(null);
  const go = useRef(onNext);
  useEffect(() => { go.current = onNext; });
  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, []);
  const quick = quickNext && good && !last;
  useEffect(() => {
    if (!quick) return;
    const timer = setTimeout(() => go.current(), QUICK_MS);
    return () => clearTimeout(timer);
  }, [quick]);
  const streakText = good && streak > 1 && (streak === 3 || streak % 5 === 0) ? (de ? `${streak} in Folge!` : `${streak} in a row!`) : null;
  return (
    <section
      className={cn(
        "dock-in sticky bottom-0 z-20 -mx-4 rounded-t-3xl border-t-4 bg-card px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_32px_-14px_oklch(0.2_0.03_255/.35)] sm:mx-0 sm:mb-3 sm:rounded-3xl sm:border-t-4 sm:pb-3.5 lg:static lg:mb-0 lg:shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)]",
        good ? "border-success" : "border-danger", className,
      )}
    >
      <div className="flex items-center gap-3">
        <div role="status" aria-live="polite" className="min-w-0 flex-1">
          <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 font-display text-lg font-bold leading-tight", good ? "text-success" : "text-danger")}>
            <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-white", good ? "bg-success dark:text-emerald-950" : "bg-danger dark:text-red-950")}>{good ? <Check className="h-4 w-4" strokeWidth={3.2} aria-hidden /> : <X className="h-4 w-4" strokeWidth={3.2} aria-hidden />}</span>
            {title ?? t(good ? "common.correct" : "common.wrong")}
            {!!points && points > 0 && <span className="text-[15px] tabular-nums">+{formatNumber(points, locale)}</span>}
            {streakText && <span className="text-[15px] text-orange-700 dark:text-orange-300">{streakText}</span>}
          </p>
          {answer && (
            <div className="mt-1.5 flex items-center gap-2 text-[17px] font-bold leading-snug">
              {flag && <FlagImage code={flag} className="w-9 shrink-0 rounded-[4px]" />}
              <span className="min-w-0 break-words">{!good && <span className="sr-only">{de ? "Richtig ist: " : "The answer is: "}</span>}{answer}</span>
            </div>
          )}
          {!good && picked && (
            <div className="mt-1 flex items-center gap-2 text-[13px] leading-snug text-muted-foreground">
              {picked.flag && <FlagImage code={picked.flag} className="w-6 shrink-0 rounded-[3px]" />}
              <span className="min-w-0">{de ? "Deine Antwort: " : "Your answer: "}{picked.label}</span>
            </div>
          )}
        </div>
        {place?.latlng && <LocatorGlobe ccn3={place.ccn3} at={place.latlng} className="-my-1" />}
      </div>
      {children && <div className="mt-2.5 space-y-2 text-[13px] leading-relaxed text-muted-foreground">{children}</div>}
      <Button ref={nextRef} size="lg" onClick={onNext} className="relative mt-3 w-full overflow-hidden">
        {quick && <span aria-hidden className="absolute inset-0 origin-left bg-black/15 motion-reduce:hidden" style={{ animation: `dock-fill ${QUICK_MS}ms linear forwards` }} />}
        <span className="relative">{nextLabel ?? (last ? (de ? "Zum Ergebnis" : "See result") : t("common.next"))}</span>
        <ArrowRight className="relative h-5 w-5" aria-hidden />
      </Button>
    </section>
  );
}

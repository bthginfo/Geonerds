"use client";

import { Check, Lightbulb, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { useT } from "@/i18n/I18nProvider";

export interface ReviewItem {
  /** Identifies the question within its game; used to practise it again and to space repeats. */
  key: string;
  good: boolean;
  /** Solved with a hint: it does not count as right, but it is no mistake either. */
  helped?: boolean;
  answer: string;
  /** What was asked, if the answer alone does not say it. */
  subject?: string;
  flag?: string;
  /** The wrong answer given. */
  picked?: string;
  /** [lat, lng] for the map of the run, where key and flag do not name a country. */
  at?: readonly [number, number];
  /** [lat, lng] of the player's guess, if it was a spot on the map. */
  from?: readonly [number, number];
}

/** Every question of a run, mistakes first: that is where there is something to learn. */
export function ReviewList({ items }: { items: ReviewItem[] }) {
  const { locale } = useT();
  const de = locale === "de";
  const sorted = [...items.filter((item) => !item.good), ...items.filter((item) => item.good)];
  return (
    <ol className="divide-y divide-border/70">
      {sorted.map((item, index) => (
        <li key={`${item.key}-${index}`} className="flex min-h-12 items-center gap-3 py-2 text-left">
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${item.good ? "bg-success/15 text-success" : item.helped ? "bg-muted text-muted-foreground" : "bg-danger/15 text-danger"}`}>
            {item.good ? <Check className="h-4 w-4" strokeWidth={3} aria-label={de ? "Richtig" : "Correct"} />
              : item.helped ? <Lightbulb className="h-4 w-4" strokeWidth={2.5} aria-label={de ? "Mit Tipp gelöst" : "Solved with a hint"} />
              : <X className="h-4 w-4" strokeWidth={3} aria-label={de ? "Falsch" : "Wrong"} />}
          </span>
          {item.flag && <FlagImage code={item.flag} className="w-8 shrink-0 rounded-[4px]" />}
          <span className="min-w-0 flex-1 text-sm leading-snug">
            <span className="font-semibold">{item.answer}</span>
            {item.subject && <span className="block text-[13px] text-muted-foreground">{item.subject}</span>}
            {item.picked && <span className="block text-[13px] text-muted-foreground">{de ? "Deine Antwort: " : "Your answer: "}{item.picked}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

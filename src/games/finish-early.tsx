"use client";

import { useT } from "@/i18n/I18nProvider";

/** Rounds to play before a run may be ended early, and the minimum left for the offer to make sense. */
const MIN_DONE = 3;
const MIN_LEFT = 2;

/** Leaving a long run through the X loses every point. This ends it properly with the rounds played so far. */
export function FinishEarly({ done, total, practice, onFinish }: {
  done: number;
  total: number;
  practice: boolean;
  onFinish: () => void;
}) {
  const { locale } = useT();
  if (done < MIN_DONE || total - done < MIN_LEFT) return null;
  const label = practice
    ? locale === "de" ? "Übung beenden" : "End practice"
    : locale === "de" ? "Hier beenden und Ergebnis ansehen" : "Finish here and see my result";
  return (
    <button
      type="button"
      onClick={onFinish}
      className="mx-auto flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {label}
    </button>
  );
}

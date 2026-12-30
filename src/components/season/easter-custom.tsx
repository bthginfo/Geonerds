"use client";

import { useState } from "react";
import { Check, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { daysToEaster } from "@/lib/season";
import { sound } from "@/lib/sound";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";
import { customOf } from "./easter-customs";

/** A question a day about how the world celebrates Easter. Nothing is scored. */
export function EasterCustom({ className }: { className?: string }) {
  const { locale } = useT();
  const de = locale === "de";
  const [today] = useState(() => new Date());
  const days = daysToEaster(today), custom = customOf(days, today);
  const [picked, setPicked] = useState<string | null>(null);
  const countries = [custom.country, ...custom.others].map(getCountryByCca3).filter((country): country is Country => Boolean(country))
    .sort((a, b) => countryName(a, locale).localeCompare(countryName(b, locale), locale));

  function pick(code: string) {
    if (picked) return;
    setPicked(code);
    if (code === custom.country) { haptic.success(); sound.correct(); } else { haptic.error(); sound.wrong(); }
  }

  return (
    <section aria-labelledby="custom-title" className={cn("flex min-w-0 flex-col rounded-3xl bg-card p-4 sm:p-5", className)}>
      <h3 id="custom-title" className="text-sm font-semibold text-muted-foreground">{de ? "Osterbrauch des Tages" : "Easter custom of the day"}</h3>
      <p className="mt-1.5 text-pretty font-display text-xl font-bold leading-[1.15]">{custom.ask[locale]}</p>
      <ul className="mt-3.5 grid gap-2">
        {countries.map((country) => {
          const right = picked !== null && country.cca3 === custom.country, wrong = picked === country.cca3 && !right;
          return (
            <li key={country.cca3}>
              <button
                type="button" onClick={() => pick(country.cca3)} aria-disabled={picked !== null}
                className={cn("flex min-h-12 w-full min-w-0 items-center gap-3 rounded-2xl px-3.5 py-2 text-left text-[15px] font-semibold leading-tight transition-[background-color,color,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transform-none",
                  picked === null ? "bg-muted hover:bg-primary/12 active:scale-[.98]" : right ? "bg-[#15803d] text-white" : wrong ? "bg-[#c62828] text-white" : "bg-muted/60 text-muted-foreground")}
              >
                <span className="grid w-8 shrink-0 place-items-center"><FlagImage code={country.cca2} rounded={false} className="max-h-6 w-full rounded-[3px]" /></span>
                <span className="min-w-0 flex-1 hyphens-auto [overflow-wrap:anywhere]">{countryName(country, locale)}</span>
                {right && <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}{wrong && <X className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 min-h-17 text-pretty text-sm leading-relaxed text-muted-foreground" aria-live="polite">
        {picked !== null ? custom.tell[locale]
          : days === -1 ? (de ? "Das ist der letzte Brauch für dieses Jahr." : "This is the last custom for this year.")
          : de ? "Morgen gibt es den nächsten Brauch." : "The next custom follows tomorrow."}
      </p>
    </section>
  );
}

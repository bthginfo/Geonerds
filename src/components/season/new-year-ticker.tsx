"use client";

import { useEffect, useState } from "react";
import { PartyPopper } from "lucide-react";
import { newYearIn, ZONE_CITIES } from "@/games/midnight-chase/zones";
import { useT } from "@/i18n/I18nProvider";
import { newYearOf } from "@/lib/season";

const JUST_NOW = 10 * 60_000;

/** Where the new year begins next. Uses real time zones and disappears after the last city. */
export function NewYearTicker() {
  const { locale } = useT();
  const de = locale === "de";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const year = newYearOf(new Date(now));
  const [starts] = useState(() => ZONE_CITIES.filter((city) => city.tier < 3).map((city) => ({ city, at: newYearIn(city.zone, year) })).sort((a, b) => a.at - b.at || a.city.tier - b.city.tier));
  const next = starts.find((entry) => entry.at > now - JUST_NOW);
  if (!next) return null;
  const cities = starts.filter((entry) => entry.at === next.at).slice(0, 2).map((entry) => entry.city[locale]).join(de ? " und " : " and ");
  const seconds = Math.ceil((next.at - now) / 1000), pad = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="mb-3 flex items-center gap-2.5 rounded-2xl bg-card px-4 py-3 text-sm">
      <PartyPopper className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      {seconds <= 0
        ? <strong>{de ? `Frohes neues Jahr, ${cities}!` : `Happy New Year, ${cities}!`}</strong>
        : <span>{de ? `${year} beginnt als Nächstes in ${cities}, in ` : `${year} begins next in ${cities}, in `}<strong className="tabular-nums">{Math.floor(seconds / 3600)}:{pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}</strong></span>}
    </p>
  );
}

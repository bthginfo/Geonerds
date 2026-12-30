import { daysToEaster, newYearOf, type Season } from "@/lib/season";
import type { Locale } from "@/lib/types";

/** The line above the title of the home page. */
export function seasonGreeting(season: Season | null, today: Date, locale: Locale): string | null {
  const de = locale === "de";
  if (season === "holiday") return de ? "Frohe Feiertage" : "Happy holidays";
  if (season === "newyear") {
    // Before midnight a wish for the way into the new year, afterwards the year itself.
    if (today.getMonth() === 0) return de ? `Frohes neues Jahr ${newYearOf(today)}` : `Happy New Year ${newYearOf(today)}`;
    return de ? "Guten Rutsch" : "Happy New Year's Eve";
  }
  if (season === "easter") {
    const left = daysToEaster(today);
    if (left > 3) return de ? `Noch ${left} Tage bis Ostern` : `${left} days until Easter`;
    return de ? "Frohe Ostern" : "Happy Easter";
  }
  return null;
}

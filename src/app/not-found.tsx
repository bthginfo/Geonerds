"use client";

import Link from "next/link";
import { SuggestedGames } from "@/components/home/suggested-games";
import { useT } from "@/i18n/I18nProvider";

export default function NotFound() {
  const { locale } = useT();
  const de = locale === "de";
  return (
    <div className="geo-page flex flex-1 flex-col items-center justify-center text-center">
      <h1 className="font-display text-4xl font-bold leading-none sm:text-5xl">{de ? "Hier ist nichts verzeichnet" : "This spot is not on the map"}</h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground sm:text-base">{de ? "Diese Seite gibt es nicht, oder sie ist umgezogen." : "This page does not exist, or it has moved."}</p>
      <Link href="/" className="mt-5 inline-flex min-h-12 items-center rounded-2xl bg-primary px-6 font-semibold text-primary-foreground">{de ? "Alle Spiele ansehen" : "See all games"}</Link>
      <SuggestedGames />
    </div>
  );
}

"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";

export default function NotFound() {
  const { locale } = useT();
  const de = locale === "de";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-20 text-center">
      <Compass className="h-10 w-10 text-primary" aria-hidden />
      <h1 className="text-2xl font-bold">{de ? "Hier ist nichts verzeichnet" : "This spot isn't on the map"}</h1>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{de ? "Diese Seite gibt es nicht oder sie ist umgezogen." : "This page doesn't exist or has moved."}</p>
      <Link href="/" className="mt-2 inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground">{de ? "Zur Startseite" : "Back to Home"}</Link>
    </div>
  );
}

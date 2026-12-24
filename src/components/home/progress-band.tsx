"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { DEX_SIZE, dexStateOf } from "@/lib/dex-state";
import { useDex } from "@/store/dex";
import { CoverArt } from "./game-art";

// Missions and activity depend on the visitor's own date and saved progress. Rendering
// them at build time caused a hydration mismatch that rebuilt the whole page.
const FieldJournal = dynamic(() => import("@/components/field-journal").then((m) => m.FieldJournal), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="min-h-20 rounded-3xl bg-card lg:min-h-72" />,
});
const CollectionCard = dynamic(async () => CollectionProgress, { ssr: false, loading: () => <div aria-hidden className="min-h-32 rounded-3xl bg-card" /> });

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

function CollectionProgress() {
  const { locale } = useT();
  const de = locale === "de";
  const hits = useDex((state) => state.hits);
  const found = Math.min(DEX_SIZE, Object.values(hits).filter((games) => dexStateOf(games) !== "locked").length);
  return (
    <Link href="/collection" className={`group flex min-h-32 flex-col justify-between rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60 transition-colors hover:bg-primary/5 sm:p-5 ${FOCUS}`}>
      <span>
        <h2 className="font-display text-xl font-bold leading-tight group-hover:text-primary">{de ? "Länder-Sammlung" : "Country collection"}</h2>
        <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{found === 0 ? (de ? "Jede richtige Antwort bringt dir ein Land." : "Every right answer adds a country.") : de ? `${found} von ${DEX_SIZE} Ländern entdeckt` : `${found} of ${DEX_SIZE} countries discovered`}</span>
      </span>
      <span className="mt-4 block h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full origin-left rounded-full bg-success" style={{ transform: `scaleX(${found / DEX_SIZE})` }} /></span>
    </Link>
  );
}

/** Playing together, and what a visitor has achieved so far. */
export function ProgressBand() {
  const { locale } = useT();
  const de = locale === "de";
  return (
    <div className="space-y-4 lg:space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr] lg:gap-5">
        <Link href="/challenges" className={`geo-tile group relative flex min-h-60 flex-col justify-end overflow-hidden rounded-3xl text-white max-lg:col-span-2 ${FOCUS}`}>
          <CoverArt id="speed-duel" gradient="from-orange-500 via-rose-500 to-fuchsia-600" sizes="(min-width: 1024px) 560px, 94vw" className="geo-cover !absolute inset-0 [&>img]:object-[50%_18%]" />
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black/90 via-black/60 to-transparent" />
          <span className="relative block p-5">
            <h2 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{de ? "Lust auf ein Duell?" : "Ready for a duel?"}</h2>
            <span className="mt-1 block max-w-md text-sm leading-snug text-white/90">{de ? "Fordere andere GeoNerds heraus oder spiel sofort gegen einen Bot." : "Challenge other GeoNerds, or play a bot right away."}</span>
          </span>
        </Link>
        <CollectionCard />
        <Link href="/leaderboard" className={`group flex min-h-32 flex-col justify-between rounded-3xl bg-card p-4 ring-1 ring-inset ring-border/60 transition-colors hover:bg-primary/5 sm:p-5 ${FOCUS}`}>
          <span>
            <h2 className="font-display text-xl font-bold leading-tight group-hover:text-primary">{de ? "Bestenliste" : "Leaderboard"}</h2>
            <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{de ? "Wer führt diesen Monat, und wo stehst du?" : "Who leads this month, and where are you?"}</span>
          </span>
          <Trophy className="mt-4 h-9 w-9 text-amber-500" strokeWidth={1.7} aria-hidden />
        </Link>
      </div>
      <FieldJournal />
    </div>
  );
}

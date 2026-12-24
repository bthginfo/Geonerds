"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Crown, Search, Star } from "lucide-react";
import { CountrySheet, dexLabel } from "@/components/collection/country-sheet";
import { PageHead } from "@/components/layout/page-head";
import { REGION_VIEW } from "@/components/map/regions";
import { WorldMap } from "@/components/map/world-map";
import { Button } from "@/components/ui/button";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { continentBlurb, continentFacts, CONTINENTS, dexScore, dexStateOf, DEX_POOL, UNLOCK_TOTAL, type Continent, type DexState } from "@/lib/dex";
import { regionLabel } from "@/lib/regions";
import type { Country } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDex } from "@/store/dex";

type Known = Exclude<DexState, "locked">;
const STATES: { id: Known; fill: string; swatch: string }[] = [
  { id: "discovered", fill: "fill-[var(--dex-discovered)]", swatch: "bg-[var(--dex-discovered)]" },
  { id: "researched", fill: "fill-[var(--dex-researched)]", swatch: "bg-[var(--dex-researched)]" },
  { id: "unlocked", fill: "fill-[var(--dex-unlocked)]", swatch: "bg-[var(--dex-unlocked)]" },
  { id: "mastered", fill: "fill-[var(--dex-mastered)]", swatch: "bg-[var(--dex-mastered)]" },
];
const FILL = Object.fromEntries(STATES.map((state) => [state.id, state.fill])) as Record<Known, string>;
const SWATCH = Object.fromEntries(STATES.map((state) => [state.id, state.swatch])) as Record<Known, string>;
const BY_CCN3 = new Map(DEX_POOL.filter((country) => country.ccn3).map((country) => [String(country.ccn3), country]));
const NONE = new Set<string>();
const noFlag = () => undefined;
const STEP = 24;

export default function CollectionPage() {
  const { t, locale } = useT();
  const de = locale === "de";
  const hits = useDex((store) => store.hits);
  const favorites = useDex((store) => store.favorites);
  const [region, setRegion] = useState<Continent | "world">("world");
  const [filter, setFilter] = useState<Known | "all" | "saved">("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(STEP);
  const [selected, setSelected] = useState<Country | null>(null);

  const known = useMemo(() => DEX_POOL
    .map((country) => ({ country, state: dexStateOf(hits[country.cca3]), score: dexScore(hits[country.cca3]) }))
    .filter((entry): entry is { country: Country; state: Known; score: number } => entry.state !== "locked"), [hits]);
  const fills = useMemo(() => new Map(known.map((entry) => [String(entry.country.ccn3), FILL[entry.state]])), [known]);
  const getFill = useCallback((ccn3: string) => fills.get(ccn3), [fills]);
  const pick = useCallback((ccn3: string) => { const country = BY_CCN3.get(ccn3); if (country) setSelected(country); }, []);

  const cells = (["world", ...CONTINENTS] as const).map((id) => ({
    id, name: id === "world" ? (de ? "Welt" : "World") : regionLabel(id, locale),
    total: DEX_POOL.filter((country) => id === "world" || country.region === id).length,
    done: known.filter((entry) => id === "world" || entry.country.region === id).length,
  }));
  const cell = cells.find((item) => item.id === region)!;
  const here = known.filter((entry) => region === "world" || entry.country.region === region);
  const saved = here.filter((entry) => favorites.includes(entry.country.cca3));
  const needle = query.trim().toLocaleLowerCase(locale);
  const list = (filter === "saved" ? saved : here)
    .filter((entry) => (filter === "all" || filter === "saved" || entry.state === filter) && (!needle || countryName(entry.country, locale).toLocaleLowerCase(locale).includes(needle)))
    .sort((a, b) => STATES.findIndex((state) => state.id === b.state) - STATES.findIndex((state) => state.id === a.state) || b.score - a.score || countryName(a.country, locale).localeCompare(countryName(b.country, locale), locale));
  const missing = cell.total - cell.done;

  return (
    <div className="geo-page flex-1">
      <PageHead
        back={{ href: "/profile", label: t("nav.profile") }} title={t("collection.title")}
        text={known.length === 0 ? (de ? "Hier entsteht deine Weltkarte. Jedes Land, das du in einem Spiel richtig hast, bekommt Farbe." : "This is where your world map grows. Every country you get right in a game takes on colour.")
          : de ? `${known.length} von ${DEX_POOL.length} Ländern hattest du schon richtig. Je öfter und in je mehr Spielen, desto kräftiger die Farbe.` : `You have got ${known.length} of ${DEX_POOL.length} countries right so far. The more often and the more games, the stronger the colour.`}
      />

      <div role="group" aria-label={de ? "Kontinent" : "Continent"} className="mt-6 grid grid-cols-3 gap-2 lg:grid-cols-6">
        {cells.map((item) => (
          <button key={item.id} type="button" aria-pressed={region === item.id} onClick={() => { setRegion(item.id); setFilter("all"); setShown(STEP); }} className={cn("min-w-0 rounded-2xl px-3 py-2.5 text-left ring-1 ring-inset transition-colors", region === item.id ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border/60 hover:bg-muted")}>
            <span className="flex items-center gap-1 truncate font-display text-lg font-bold leading-tight">{item.name}{item.done === item.total && <Crown className="h-4 w-4 shrink-0" aria-label={de ? "vollständig entdeckt" : "all discovered"} />}</span>
            <span className={cn("text-[13px] tabular-nums", region === item.id ? "text-primary-foreground/90" : "text-muted-foreground")}>{item.done} {de ? "von" : "of"} {item.total}</span>
          </button>
        ))}
      </div>

      <div className="map-sea relative mt-3 h-60 overflow-hidden rounded-3xl sm:h-[26rem] lg:h-[31rem]">
        <WorldMap embedded found={NONE} flagByCcn3={noFlag} getFill={getFill} onPick={pick} region={region === "world" ? undefined : REGION_VIEW[region]} />
      </div>

      {region !== "world" && (
        <section className="mt-5 grid gap-x-12 gap-y-4 lg:grid-cols-[1fr_1.4fr]" aria-label={cell.name}>
          <p className="text-[15px] leading-relaxed text-muted-foreground">{continentBlurb(region, locale)}</p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {continentFacts(region, locale).map((fact) => <div key={fact.label} className="min-w-0"><dt className="text-[13px] text-muted-foreground">{fact.label}</dt><dd className="break-words font-semibold leading-snug">{fact.value}</dd></div>)}
          </dl>
        </section>
      )}

      {here.length > 0 && (
        <section className="mt-8" aria-label={de ? "Entdeckte Länder" : "Discovered countries"}>
          <div className="flex flex-wrap items-center gap-2">
            <FilterChip active={filter === "all"} onClick={() => { setFilter("all"); setShown(STEP); }} label={de ? "Alle" : "All"} count={here.length} />
            {STATES.map((state) => {
              const count = here.filter((entry) => entry.state === state.id).length;
              return count > 0 && <FilterChip key={state.id} active={filter === state.id} onClick={() => { setFilter(state.id); setShown(STEP); }} label={dexLabel(state.id, locale)} count={count} mark={<span className={cn("h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-black/15", state.swatch)} aria-hidden />} />;
            })}
            {saved.length > 0 && <FilterChip active={filter === "saved"} onClick={() => { setFilter("saved"); setShown(STEP); }} label={de ? "Gemerkt" : "Saved"} count={saved.length} mark={<Star className="h-3.5 w-3.5 fill-current text-warning" aria-hidden />} />}
            {here.length > 12 && (
              <label className="geo-control flex w-full items-center gap-2 !py-0 sm:ml-auto sm:w-64">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <input type="search" aria-label={t("collection.searchLabel")} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={de ? "Land suchen" : "Find a country"} className="min-h-10 min-w-0 flex-1 bg-transparent outline-none" />
              </label>
            )}
          </div>
          {list.length === 0 && <p role="status" className="py-10 text-center text-muted-foreground">{de ? "Keins deiner Länder passt dazu." : "None of your countries match."}</p>}
          <ul className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 lg:grid-cols-8">
            {list.slice(0, shown).map(({ country, state, score }) => (
              <li key={country.cca3} className="min-w-0">
                <button type="button" onClick={() => setSelected(country)} aria-label={`${countryName(country, locale)}, ${dexLabel(state, locale)}`} className="group block w-full text-center">
                  <span className="relative block rounded-xl bg-card p-2 ring-1 ring-inset ring-border/70 transition-shadow group-hover:ring-2 group-hover:ring-primary/60">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/flags-true/${country.flag.toLowerCase()}.svg`} alt="" loading="lazy" decoding="async" className="aspect-[3/2] w-full object-contain" />
                    {state === "mastered" && <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[var(--dex-mastered)] text-amber-950 ring-2 ring-background"><Crown className="h-3.5 w-3.5" aria-hidden /></span>}
                  </span>
                  <span className="mt-1.5 line-clamp-2 break-words text-[13px] font-semibold leading-tight">{countryName(country, locale)}</span>
                  <span className="mx-auto mt-1.5 block h-1.5 w-14 overflow-hidden rounded-full bg-muted" aria-hidden><span className={cn("block h-full rounded-full", SWATCH[state])} style={{ width: `${Math.min(100, (score / UNLOCK_TOTAL) * 100)}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          {list.length > shown && <div className="mt-6 text-center"><Button variant="secondary" onClick={() => setShown(list.length)}>{de ? `Alle ${list.length} zeigen` : `Show all ${list.length}`}</Button></div>}
        </section>
      )}

      {missing > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-primary/10 p-5">
          <p className="min-w-0 flex-1 basis-60 text-[15px] font-medium leading-relaxed">{region === "world"
            ? (de ? `${missing} Länder warten noch auf deine erste richtige Antwort.` : `${missing} countries are still waiting for your first right answer.`)
            : (de ? `In ${cell.name} ${missing === 1 ? "fehlt dir noch ein Land" : `fehlen dir noch ${missing} Länder`}.` : `${missing === 1 ? "One country is" : `${missing} countries are`} still missing in ${cell.name === "Americas" ? "the Americas" : cell.name}.`)}</p>
          <Link href="/play/flags" className="inline-flex min-h-12 items-center rounded-2xl bg-primary px-5 font-semibold text-primary-foreground">{de ? "Länder entdecken" : "Discover countries"}</Link>
        </div>
      )}
      {selected && <CountrySheet country={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function FilterChip({ active, onClick, label, count, mark }: { active: boolean; onClick: () => void; label: string; count: number; mark?: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors", active ? "bg-foreground text-background ring-foreground" : "bg-card ring-border/70 hover:bg-muted")}>
      {mark}{label}<span className={cn("tabular-nums", active ? "text-background/75" : "text-muted-foreground")}>{count}</span>
    </button>
  );
}

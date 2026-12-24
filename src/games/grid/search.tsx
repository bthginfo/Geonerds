"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { COUNTRIES, countryName } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { useT } from "@/i18n/I18nProvider";
import { normalize } from "@/lib/fuzzy";
import { cn } from "@/lib/utils";

/** Both languages, aliases and spellings without accents ("Holland", "UK", "Cote d'Ivoire"). */
const SEARCH_NAMES = new Map(COUNTRIES.map((country) => [country.cca3, [country.name.en, country.name.de, ...countryAccepted(country)].map(normalize)]));

/** Every country, best match first. The list never tells which ones fit. */
export function CountrySearch({ used, onPick, onClose, inputRef }: {
  used: ReadonlySet<string>;
  onPick: (code: string) => void;
  /** Phone only: back to the whole board. */
  onClose: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { locale } = useT();
  const de = locale === "de";
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const term = normalize(query);
  const all = useMemo(() => COUNTRIES.filter((country) => country.independent).sort((a, b) => countryName(a, locale).localeCompare(countryName(b, locale), locale)), [locale]);
  const found = useMemo(() => {
    if (!term) return all;
    const rank = (code: string) => Math.min(...SEARCH_NAMES.get(code)!.map((name) => (name === term ? 0 : name.startsWith(term) ? 1 : name.split(/[\s-]/).some((word) => word.startsWith(term)) ? 2 : name.includes(term) ? 3 : 9)));
    return all.map((country) => ({ country, rank: rank(country.cca3) })).filter((entry) => entry.rank < 9).sort((a, b) => a.rank - b.rank).map((entry) => entry.country);
  }, [all, term]);
  const current = term ? Math.min(active, found.length - 1) : active;
  useEffect(() => {
    // Within the list only: the page itself must never move.
    const box = list.current, item = box?.children[current] as HTMLElement | undefined;
    if (!box || !item) return;
    if (item.offsetTop < box.scrollTop) box.scrollTop = item.offsetTop - 4;
    else if (item.offsetTop + item.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = item.offsetTop + item.offsetHeight - box.clientHeight + 4;
  }, [current]);

  function pick(code: string) {
    setQuery(""); setActive(0);
    if (list.current) list.current.scrollTop = 0;
    onPick(code);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{de ? "Land suchen" : "Search for a country"}</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef} type="text" role="combobox" aria-expanded aria-controls={listId} aria-autocomplete="list" aria-activedescendant={term && found[current] ? `${listId}-${found[current].cca3}` : undefined}
            value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(0, Math.min(found.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)))); }
              else if (event.key === "Enter") { event.preventDefault(); const country = found[current]; if (term && country && !used.has(country.cca3)) pick(country.cca3); }
              else if (event.key === "Escape") { event.preventDefault(); if (query) setQuery(""); else onClose(); }
            }}
            placeholder={de ? "Land suchen" : "Search for a country"} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
            className="h-12 w-full rounded-2xl border-2 border-border bg-card pl-11 pr-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus:border-primary"
          />
        </label>
        <button type="button" onClick={onClose} aria-label={de ? "Zurück zum Raster" : "Back to the grid"} className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-muted text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      {/* Swiping through the list puts the keyboard away. */}
      <ul ref={list} id={listId} role="listbox" aria-label={de ? "Länder" : "Countries"} onTouchMove={() => inputRef.current?.blur()} className="relative grid min-h-0 flex-1 basis-0 auto-rows-min grid-cols-2 content-start gap-1.5 overflow-y-auto overscroll-contain pb-2 lg:pr-1">
        {found.map((country, index) => {
          const taken = used.has(country.cca3), on = !!term && index === current;
          return (
            <li key={country.cca3} id={`${listId}-${country.cca3}`} role="option" aria-selected={on} aria-disabled={taken || undefined}>
              <button type="button" tabIndex={-1} disabled={taken} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(country.cca3)} className={cn("flex min-h-12 w-full items-center gap-2 rounded-xl border-2 bg-card px-2 py-1 text-left text-[14px] font-semibold leading-[1.1] hover:border-primary/60 disabled:opacity-45", on ? "border-primary bg-primary/10" : "border-transparent dark:border-border")}>
                <FlagImage code={country.flag} className="w-8 shrink-0 rounded-[4px]" />
                <span lang={locale} className="min-w-0 hyphens-auto break-words">{countryName(country, locale)}</span>
                {taken && <Check className="ml-auto h-4 w-4 shrink-0" aria-label={de ? "schon benutzt" : "already used"} />}
              </button>
            </li>
          );
        })}
        {!found.length && <li className="col-span-2 py-6 text-center text-sm text-muted-foreground">{de ? "Kein Land gefunden." : "No country found."}</li>}
      </ul>
    </div>
  );
}

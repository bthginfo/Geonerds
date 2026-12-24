"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, Clock3, Crown, Lightbulb, LoaderCircle, Lock, RotateCcw, Star, Users, Utensils } from "lucide-react";
import { FlagImage } from "@/components/flag-image";
import { CountryOutline } from "@/components/map/country-outline";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { countryName } from "@/data/countries";
import type { CountryCuisine } from "@/data/country-cuisines";
import type { CountryRecipe, CountryRecipePayload } from "@/data/country-recipe-types";
import { useT } from "@/i18n/I18nProvider";
import type { CountryDiscoveryPresentation } from "@/lib/country-discovery";
import { dexCoolFacts, dexFacts, dexGameCount, dexRawHits, dexScore, dexStateOf, MASTER_GAMES, MASTER_TOTAL, PER_GAME_CAP, RESEARCH_TOTAL, UNLOCK_TOTAL, type DexState } from "@/lib/dex";
import { DISCOVERY_CONTENT_VERSION } from "@/lib/discovery-version";
import type { Country, Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDex } from "@/store/dex";

let recipes: Promise<CountryRecipePayload> | null = null;
const discoveries = new Map<string, Promise<CountryDiscoveryPresentation>>();

function loadRecipes() {
  recipes ??= fetch(`/data/country-recipes.json?v=${DISCOVERY_CONTENT_VERSION}`, { cache: "force-cache" }).then(async (response) => {
    if (!response.ok) throw new Error(`Recipe data request failed (${response.status})`);
    const payload = await response.json() as Partial<CountryRecipePayload>;
    if (payload.version !== 1 || !payload.countries || typeof payload.countries !== "object") throw new Error("Unsupported recipe data payload");
    return payload as CountryRecipePayload;
  }).catch((error) => { recipes = null; throw error; });
  return recipes;
}

function loadDiscovery(cca3: string) {
  const existing = discoveries.get(cca3);
  if (existing) return existing;
  const request = fetch(`/api/collection/${encodeURIComponent(cca3)}?v=${DISCOVERY_CONTENT_VERSION}`, { cache: "force-cache" }).then(async (response) => {
    if (!response.ok) throw new Error(`Discovery request failed (${response.status})`);
    const payload = await response.json() as Partial<CountryDiscoveryPresentation>;
    if (!payload.cuisine || !payload.outline?.d) throw new Error("Unsupported discovery payload");
    return payload as CountryDiscoveryPresentation;
  }).catch((error) => { discoveries.delete(cca3); throw error; });
  discoveries.set(cca3, request);
  return request;
}

const LABELS: Record<DexState, { en: string; de: string }> = {
  locked: { en: "Unknown", de: "Unbekannt" },
  discovered: { en: "Discovered", de: "Entdeckt" },
  researched: { en: "Researched", de: "Erforscht" },
  unlocked: { en: "Complete", de: "Komplett" },
  mastered: { en: "Mastered", de: "Gemeistert" },
};
export const dexLabel = (state: DexState, locale: Locale) => LABELS[state][locale];

/** Everything known about one country so far. */
export function CountrySheet({ country, onClose }: { country: Country; onClose: () => void }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const hits = useDex((store) => store.hits[country.cca3]);
  const favorite = useDex((store) => store.favorites.includes(country.cca3));
  const toggleFavorite = useDex((store) => store.toggleFavorite);
  const state = dexStateOf(hits);
  const complete = state === "unlocked" || state === "mastered";
  const [discovery, setDiscovery] = useState<CountryDiscoveryPresentation | null>(null);
  const [cooking, setCooking] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const recipeRef = useRef<HTMLButtonElement>(null);
  const name = countryName(country, locale);

  useEffect(() => {
    if (!complete) return;
    let active = true;
    loadDiscovery(country.cca3).then((loaded) => { if (active) setDiscovery(loaded); }).catch(() => { /* The sheet stays useful without the extras. */ });
    return () => { active = false; };
  }, [complete, country.cca3]);

  const show = (recipe: boolean) => {
    setCooking(recipe);
    requestAnimationFrame(() => (recipe ? backRef : recipeRef).current?.focus());
  };

  if (state === "locked") {
    return (
      <Modal open onClose={onClose} title={de ? "Noch unbekannt" : "Still unknown"}>
        <div className="map-sea grid h-36 place-items-center rounded-2xl font-display text-7xl font-bold text-foreground/40" aria-hidden>?</div>
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">{de ? "Dieses Land hattest du noch in keinem Spiel richtig. Sobald es klappt, stehen hier Name, Flagge und die ersten Fakten." : "You have not got this country right in any game yet. Once you do, its name, flag and first facts appear here."}</p>
        <Link href="/play/flags" className="mt-5 flex min-h-12 items-center justify-center rounded-2xl bg-primary px-5 font-semibold text-primary-foreground">{de ? "Flaggen-Quiz spielen" : "Play the flag quiz"}</Link>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title={cooking && discovery ? discovery.cuisine.dish[locale] : name} className="sm:!max-w-lg">
      {cooking && discovery ? (
        <>
          <button ref={backRef} type="button" onClick={() => show(false)} className="-ml-1.5 -mt-3 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" aria-hidden />{t("collection.cuisine.backToCountry", { country: name })}</button>
          <Recipe cuisine={discovery.cuisine} cca3={country.cca3} />
        </>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <span className="grid h-32 place-items-center rounded-2xl bg-muted p-4"><FlagImage code={country.flag} className="max-h-full w-full max-w-36 rounded-md shadow-sm" /></span>
            <span className={cn("grid h-32 place-items-center rounded-2xl p-4", complete ? "map-sea" : "bg-muted")}>
              {discovery ? <CountryOutline d={discovery.outline.d} label={de ? `Umriss von ${name}` : `Outline of ${name}`} className="max-h-24" pathClassName="fill-[var(--map-land)] stroke-[var(--map-border)]" />
                : complete ? null
                  : <span className="flex flex-col items-center gap-1.5 text-center text-xs font-medium leading-snug text-muted-foreground"><Lock className="h-5 w-5" aria-hidden />{de ? "Umriss und Landesgericht gibt es bei „Komplett“" : "Outline and national dish come with “Complete”"}</span>}
            </span>
          </div>

          <Progress hits={hits} state={state} />

          {discovery && (
            <section className="rounded-2xl bg-amber-100 p-4 text-amber-950 dark:bg-amber-400/15 dark:text-amber-50">
              <h3 className="font-display text-xl font-bold leading-tight">{discovery.cuisine.dish[locale]}</h3>
              <p className="mt-1.5 text-sm leading-relaxed">{discovery.cuisine.blurb[locale]}</p>
              <Meta cuisine={discovery.cuisine} />
              <button ref={recipeRef} type="button" onClick={() => show(true)} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 font-semibold text-amber-950 hover:bg-amber-400"><Utensils className="h-4 w-4" aria-hidden />{t("collection.cuisine.viewRecipe")}</button>
            </section>
          )}

          <Facts country={country} hits={hits} />

          <button type="button" aria-pressed={favorite} onClick={() => toggleFavorite(country.cca3)} className="flex min-h-11 items-center gap-2 rounded-xl bg-muted px-4 text-sm font-semibold hover:bg-muted/70"><Star className={cn("h-4 w-4 text-warning", favorite && "fill-current")} aria-hidden />{favorite ? (de ? "Gemerkt" : "Saved") : (de ? "Land merken" : "Save this country")}</button>
        </div>
      )}
    </Modal>
  );
}

const STAGES: { state: DexState; from: number; to: number; fill: string }[] = [
  { state: "discovered", from: 0, to: 1, fill: "bg-[var(--dex-discovered)]" },
  { state: "researched", from: 1, to: RESEARCH_TOTAL, fill: "bg-[var(--dex-researched)]" },
  { state: "unlocked", from: RESEARCH_TOTAL, to: UNLOCK_TOTAL, fill: "bg-[var(--dex-unlocked)]" },
];

/** The four stages of a country, and what is missing for the next one. */
function Progress({ hits, state }: { hits?: Record<string, number>; state: DexState }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const score = dexScore(hits), raw = dexRawHits(hits), games = dexGameCount(hits);
  const mastery = Math.min(raw / MASTER_TOTAL, games / MASTER_GAMES);
  const missing = (state === "discovered" ? RESEARCH_TOTAL : UNLOCK_TOTAL) - score;
  const next = dexLabel(state === "discovered" ? "researched" : "unlocked", locale);
  const list = Object.entries(hits ?? {}).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);
  return (
    <section aria-label={de ? "Fortschritt" : "Progress"}>
      <ol className="grid grid-cols-4 gap-1.5">
        {STAGES.map((stage) => <Stage key={stage.state} label={dexLabel(stage.state, locale)} value={Math.min(1, Math.max(0, (score - stage.from) / (stage.to - stage.from)))} fill={stage.fill} current={state === stage.state} />)}
        <Stage label={dexLabel("mastered", locale)} value={state === "mastered" ? 1 : state === "unlocked" ? Math.min(.96, mastery) : 0} fill="bg-[var(--dex-mastered)]" current={state === "mastered"} />
      </ol>
      <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
        {state === "mastered" && <Crown className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />}
        {state === "mastered" ? (de ? `Gemeistert mit ${raw} richtigen Antworten in ${games} Spielen.` : `Mastered with ${raw} right answers in ${games} games.`)
          : state === "unlocked" ? (de ? `Für „Gemeistert“ brauchst du ${MASTER_TOTAL} richtige Antworten in ${MASTER_GAMES} verschiedenen Spielen. Bisher sind es ${raw} in ${games}.` : `“Mastered” takes ${MASTER_TOTAL} right answers in ${MASTER_GAMES} different games. So far you have ${raw} in ${games}.`)
            : de ? `Noch ${missing} ${missing === 1 ? "richtige Antwort" : "richtige Antworten"} bis „${next}“. Pro Spiel zählen höchstens ${PER_GAME_CAP}.` : `${missing} more right ${missing === 1 ? "answer" : "answers"} until “${next}”. Each game counts at most ${PER_GAME_CAP}.`}
      </p>
      {list.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {list.map(([game, count]) => <li key={game} className="rounded-lg bg-muted px-2.5 py-1 text-[13px]">{t(`games.${game}.name`)} <span className="font-semibold tabular-nums">{count}×</span></li>)}
        </ul>
      )}
    </section>
  );
}

function Stage({ label, value, fill, current }: { label: string; value: number; fill: string; current: boolean }) {
  return (
    <li className="min-w-0" aria-current={current ? "step" : undefined}>
      <span className="block h-2.5 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", fill)} style={{ width: `${value * 100}%` }} /></span>
      <span className={cn("mt-1.5 block truncate text-xs", current ? "font-bold" : "text-muted-foreground")}>{label}</span>
    </li>
  );
}

function Facts({ country, hits }: { country: Country; hits?: Record<string, number> }) {
  const { t, locale } = useT();
  const score = dexScore(hits);
  const facts = dexFacts(country, score, locale), cool = dexCoolFacts(country, score, locale);
  return (
    <section>
      <h3 className="font-display text-lg font-bold">{locale === "de" ? "Was du schon weißt" : "What you know so far"}</h3>
      <dl className="mt-2 divide-y divide-border/60">
        {facts.map((fact) => <div key={fact.label} className="flex items-baseline justify-between gap-4 py-2 text-[15px]"><dt className="shrink-0 text-muted-foreground">{fact.label}</dt><dd className="min-w-0 text-right font-semibold">{fact.value}</dd></div>)}
      </dl>
      {score < UNLOCK_TOTAL && <p className="mt-2 text-sm text-muted-foreground">{t("collection.moreToReveal")}</p>}
      {cool.length > 0 && <ul className="mt-4 space-y-3">{cool.map((fact) => <li key={fact} className="flex items-start gap-2.5 text-[15px] leading-relaxed"><Lightbulb className="mt-1 h-4 w-4 shrink-0 text-warning" aria-hidden />{fact}</li>)}</ul>}
    </section>
  );
}

function Meta({ cuisine }: { cuisine: CountryCuisine }) {
  const { t } = useT();
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5 text-[13px] font-medium [&>li]:rounded-lg [&>li]:bg-white/70 [&>li]:px-2.5 [&>li]:py-1 dark:[&>li]:bg-white/10">
      <li className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" aria-hidden />{t("collection.cuisine.minutes", { n: cuisine.totalMinutes })}</li>
      <li className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" aria-hidden />{t("collection.cuisine.servings", { n: cuisine.servings })}</li>
      <li>{t(`collection.cuisine.diet.${cuisine.diet}`)}</li>
      {cuisine.allergens.map((allergen) => <li key={allergen}>{t(`collection.cuisine.allergen.${allergen}`)}</li>)}
    </ul>
  );
}

function Recipe({ cuisine, cca3 }: { cuisine: CountryCuisine; cca3: string }) {
  const { t, locale } = useT();
  const [recipe, setRecipe] = useState<CountryRecipe | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loadRecipes().then((payload) => {
      const next = payload.countries[cca3];
      if (!active) return;
      if (next) setRecipe(next); else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [cca3, attempt]);

  if (failed) return <div className="grid min-h-48 place-items-center content-center gap-4 rounded-2xl bg-muted p-6 text-center" role="alert"><p className="font-semibold">{t("collection.cuisine.error")}</p><Button onClick={() => { setFailed(false); setAttempt((value) => value + 1); }}><RotateCcw className="h-4 w-4" aria-hidden />{t("common.retry")}</Button></div>;
  if (!recipe) return <p className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground" role="status"><LoaderCircle className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden />{t("collection.cuisine.loading")}</p>;
  return (
    <article className="space-y-6 text-[15px] leading-relaxed">
      <div className="rounded-2xl bg-amber-100 p-4 text-amber-950 dark:bg-amber-400/15 dark:text-amber-50"><p>{cuisine.blurb[locale]}</p><Meta cuisine={cuisine} /></div>
      <section><h3 className="font-display text-lg font-bold">{t("collection.cuisine.ingredients")}</h3><ul className="mt-1 divide-y divide-border/60">{recipe.ingredients.map((item) => <li key={item[locale]} className="py-2">{item[locale]}</li>)}</ul></section>
      <section><h3 className="font-display text-lg font-bold">{t("collection.cuisine.method")}</h3><ol className="mt-3 space-y-4">{recipe.steps.map((step, index) => <li key={index} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-500 text-sm font-bold text-amber-950">{index + 1}</span><span>{step[locale]}</span></li>)}</ol></section>
      {recipe.note && <p className="rounded-2xl bg-muted p-4"><strong>{t("collection.cuisine.recipeNote")}: </strong>{recipe.note[locale]}</p>}
      <p className="flex items-start gap-2.5 text-sm text-muted-foreground"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden /><span><strong className="text-foreground">{t("collection.cuisine.safetyTitle")}: </strong>{t("collection.cuisine.safetyWarning")}</span></p>
    </article>
  );
}

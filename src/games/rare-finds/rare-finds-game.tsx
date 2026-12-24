"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Loader2, Search, X } from "lucide-react";
import type { PlayHandlers } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { useGameInfo } from "@/components/game/game-help";
import { GameTopBar, ScorePill, StreakPill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import type { Country, Locale } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { dailyPuzzleNumber, dailyStreak, isDailyVariant, puzzleSeed, utcDateKey, writeDailyRecord } from "@/games/puzzle-kit";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { fetchRareDistribution, postRareAnswer } from "./api";
import { isDirectMatch, rareSuggestions, resolveTyped } from "./answer-input";
import { whyNot } from "./explain";
import { FindsMap, RARITY_CHIP, preloadFindsMap } from "./finds-map";
import { RARE_PROMPTS, commonExamples, freshBoard, generateRareBoard, getRarePrompt, isAcceptedAnswer, rareExamples, type RarePrompt } from "./generator";
import { buildShareText, liveWeight, longestValidRun, scoreAnswer, type RaritySource } from "./scoring";
import { RARE_DIFFICULTY, RARE_GAME_ID, dailySeedForDay, type RareDistribution } from "./validate";

/** From this many real answers on, shares are shown as percentages instead of plain counts. */
const PERCENT_FROM = 10;

interface PromptResult {
  promptId: string;
  /** cca3 of the chosen country; null when the prompt was skipped. */
  answer: string | null;
  valid: boolean;
  borderline: boolean;
  points: number;
  source: RaritySource;
  share: number | null;
  /** Today's answers for this prompt (daily runs only). */
  distribution: RareDistribution | null;
}
interface Notice { text: string; suggestion?: Country }
interface Outcome { results: PromptResult[]; score: number; share: string; streak: number; endedAt: number }

/** Names a prompt across runs. Lower case: the map of the run would read "DEU" as an answer. */
const keyOf = (prompt: RarePrompt) => prompt.id.toLowerCase();
/** Step on the rarity scale; without live answers it is the tier of the country. */
const stepOf = (points: number) => (points >= 85 ? 3 : points >= 70 ? 2 : points >= 55 ? 1 : 0);

function formatShare(share: number, locale: Locale): string {
  const format = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  if (share > 0 && share < 0.01) return `<${format.format(0.01)}`;
  return format.format(share);
}

function nameOf(cca3: string, locale: Locale): string {
  const country = getCountryByCca3(cca3);
  return country ? countryName(country, locale) : cca3;
}

/** Everything found so far: one compartment per prompt, the rarer the find the darker its lining. */
function FindsTray({ results, total, open, practice }: { results: PromptResult[]; total: number; /** Compartment waiting for an answer. */ open: number | null; practice: boolean }) {
  const { t } = useT();
  const reduced = useReducedMotion();
  return (
    <ol aria-label={t("rarefinds.progress")} className="flex gap-1.5">
      {Array.from({ length: total }, (_, index) => {
        const result = results[index];
        const current = index === open;
        const country = result?.valid && result.answer ? getCountryByCca3(result.answer) : undefined;
        const n = index + 1;
        const label = !result ? t(current ? "rarefinds.stepCurrent" : "rarefinds.stepUpcoming", { n })
          : !result.valid ? t("rarefinds.stepMiss", { n }) : practice ? t("rarefinds.stepValid", { n }) : t("rarefinds.stepScored", { n, points: result.points });
        return (
          <li
            key={index} aria-label={label} aria-current={current ? "step" : undefined}
            className={cn(
              "flex h-12 min-w-0 max-w-24 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[13px] font-bold tabular-nums leading-none transition-colors lg:h-14",
              result?.valid ? RARITY_CHIP[practice ? 1 : stepOf(result.points)] : "bg-foreground/[.06] text-muted-foreground shadow-[inset_0_2px_5px_oklch(0.2_0.03_255/.14)]",
              current && "text-primary ring-2 ring-primary",
            )}
          >
            {country ? (
              <motion.span aria-hidden initial={reduced ? false : { y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 460, damping: 20, delay: 0.25 }} className="flex flex-col items-center gap-1">
                <FlagImage code={country.flag} className={cn("rounded-[3px]", practice ? "h-6" : "h-5")} rounded={false} />
                {!practice && result.points}
              </motion.span>
            ) : result ? <X className="h-5 w-5 text-danger" strokeWidth={2.6} aria-hidden /> : <span aria-hidden className="text-base">{n}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** What others answered today, most common first; the own country is marked. */
function TopAnswers({ distribution, answer, className }: { distribution: RareDistribution; answer: string | null; className?: string }) {
  const { t, locale } = useT();
  const headingId = useId();
  // Five rows at most; the own answer always is one of them.
  const mineMissing = Boolean(answer && distribution.count > 0 && !distribution.top.slice(0, 5).some((row) => row.answer === answer));
  const rows = distribution.top.slice(0, mineMissing ? 4 : 5);
  if (mineMissing) rows.push({ answer: answer!, count: distribution.count });
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section aria-labelledby={headingId} className={className}>
      <h3 id={headingId} className="font-display text-base font-bold">{t("rarefinds.topAnswers")}</h3>
      <ol className="mt-2 space-y-2">
        {rows.map((row) => {
          const country = getCountryByCca3(row.answer);
          const mine = row.answer === answer;
          return (
            <li key={row.answer} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2.5 text-sm">
              {country && <FlagImage code={country.flag} rounded={false} className="h-4.5 w-auto max-w-8 justify-self-center rounded-[3px]" />}
              <span className={cn("min-w-0 truncate", mine && "font-bold")}><span lang={locale}>{nameOf(row.answer, locale)}</span>{mine && <span className="font-medium text-primary"> ({t("rarefinds.you")})</span>}</span>
              <span className="font-semibold tabular-nums text-muted-foreground">{shareOf(row.count, distribution.total, locale)}</span>
              <span aria-hidden className="col-span-2 col-start-2 h-1.5 overflow-hidden rounded-full bg-foreground/10"><span className={cn("block h-full rounded-full", mine ? "bg-primary" : "bg-foreground/35")} style={{ width: `${(row.count / max) * 100}%` }} /></span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Desktop, next to the map: the finds so far with their prompts, while the next answer is being typed. */
function FindsList({ results, practice }: { results: PromptResult[]; practice: boolean }) {
  const { t, locale } = useT();
  return (
    <ol aria-label={t("rarefinds.progress")} className="divide-y divide-border/70">
      {results.map((result) => {
        const country = result.answer ? getCountryByCca3(result.answer) : undefined;
        return (
          <li key={result.promptId} className="grid min-h-14 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2 text-sm">
            {result.valid && country ? <FlagImage code={country.flag} rounded={false} className="h-5 w-auto max-w-9 justify-self-center rounded-[3px]" /> : <X className="h-5 w-5 justify-self-center text-danger" strokeWidth={2.6} aria-hidden />}
            <span className="min-w-0 leading-snug">
              <span lang={locale} className={cn("block font-semibold", !result.valid && "text-muted-foreground")}>{country ? countryName(country, locale) : t("rarefinds.skipped")}</span>
              <span className="block text-[13px] text-muted-foreground">{t(getRarePrompt(result.promptId)!.labelKey)}</span>
            </span>
            {!practice && <span className="font-bold tabular-nums">{result.points}</span>}
          </li>
        );
      })}
    </ol>
  );
}

const shareOf = (count: number, total: number, locale: Locale) => (total >= PERCENT_FROM ? formatShare(count / total, locale) : `${formatNumber(count, locale)}×`);

export function RareFindsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const { practice, challenge, variant, recent, onExit, onFinish } = handlers;
  const daily = isDailyVariant(variant) && !challenge;
  /** Only ranked daily runs talk to the server; everything else uses the estimate. */
  const live = daily && !practice;
  const only = useGameInfo()?.only;

  const [startedAt] = useState(() => Date.now());
  const [day] = useState(() => utcDateKey(new Date(startedAt)));
  const [prompts] = useState<RarePrompt[]>(() => {
    // Practising mistakes: exactly those prompts, whatever board they came from.
    const missed = only ? RARE_PROMPTS.filter((prompt) => only.has(keyOf(prompt))) : [];
    if (missed.length) return missed;
    const seed = daily ? dailySeedForDay(day) : puzzleSeed(RARE_GAME_ID, { variant, difficulty: RARE_DIFFICULTY, seed: handlers.seed, challenge });
    const board = daily || challenge || !recent ? generateRareBoard(seed) : freshBoard(seed, recent.seen);
    return board.promptIds.map((id) => getRarePrompt(id)!);
  });

  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<PromptResult[]>([]);
  const [phase, setPhase] = useState<"answer" | "checking" | "reveal">("answer");
  /** The country just locked in, while the server is asked. */
  const [pending, setPending] = useState<Country | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  /** The highlighted suggestion was chosen with the arrow keys. */
  const steered = useRef(false);
  const alive = useRef(true);
  /** Set with the last answer: from then on leaving counts as finished. */
  const decided = useRef<Outcome | null>(null);
  const reported = useRef(false);
  const listId = useId();
  const promptId = useId();

  useEffect(() => {
    alive.current = true;
    preloadFindsMap();
    return () => { alive.current = false; };
  }, []);

  const prompt = prompts[index];
  const promptLabel = t(prompt.labelKey);
  const used = useMemo(() => new Set(results.flatMap((entry) => (entry.answer ? [entry.answer] : []))), [results]);
  const suggestions = useMemo(() => (phase === "answer" ? rareSuggestions(query, used, locale) : []), [phase, query, used, locale]);
  const highlighted = suggestions.length ? suggestions[Math.min(active, suggestions.length - 1)] : undefined;
  const result = phase === "reveal" ? results[index] : undefined;
  const pick = result?.answer ? getCountryByCca3(result.answer) ?? null : pending;
  const score = practice ? 0 : results.reduce((sum, entry) => sum + entry.points, 0);
  const last = index + 1 >= prompts.length;
  let streak = 0;
  for (let position = results.length - 1; position >= 0 && results[position].valid; position--) streak++;
  // Named in the dock and flagged on the map. After a miss also two well-known ones.
  const examples = useMemo(() => {
    if (!result) return [];
    const rare = rareExamples(prompt, used);
    return result.valid ? rare : [...new Set([...commonExamples(prompt, used), ...rare.slice(0, 2)])];
  }, [result, prompt, used]);

  // On a touch screen the keyboard would cover the map before anyone has read the prompt.
  useEffect(() => {
    if (phase === "answer" && window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus({ preventScroll: true });
  }, [phase, index]);

  function decide(all: PromptResult[]) {
    const total = practice ? 0 : all.reduce((sum, entry) => sum + entry.points, 0);
    const name = t("games.rare-finds.name");
    const dealt = new Date(startedAt);
    const share = buildShareText(daily ? `GeoNerds ${name} #${dailyPuzzleNumber(dealt)}` : `GeoNerds ${name} · ${t(challenge ? "rarefinds.kickerChallenge" : "rarefinds.shareEndless")}`, all);
    if (live) writeDailyRecord(RARE_GAME_ID, RARE_DIFFICULTY, { solved: true, score: total, share, at: Date.now() }, dealt);
    decided.current = { results: all, score: total, share, streak: live ? dailyStreak(RARE_GAME_ID, dealt) : 0, endedAt: Date.now() };
  }

  async function commit(country: Country | null) {
    if (busy.current || phase !== "answer") return;
    if (country && used.has(country.cca3)) { setNotice({ text: t("rarefinds.alreadyUsed", { name: countryName(country, locale) }) }); return; }
    busy.current = true;
    steered.current = false;
    setQuery("");
    setActive(0);
    setNotice(null);
    setConfirmSkip(false);
    const valid = Boolean(country && isAcceptedAnswer(prompt, country.cca3));
    let distribution: RareDistribution | null = null;
    if (live) {
      setPending(country);
      setPhase("checking");
      const lookup = valid && country ? await postRareAnswer({ day, promptIndex: index, promptId: prompt.id, answer: country.cca3 }) : await fetchRareDistribution(day, index);
      if (!alive.current) return;
      if (lookup.kind === "live") distribution = lookup.distribution;
    }
    const scored = scoreAnswer({ valid, tier: country?.difficulty ?? 1, live, distribution: valid ? distribution : null });
    const entry: PromptResult = {
      promptId: prompt.id, answer: country?.cca3 ?? null, valid, borderline: Boolean(country && valid && prompt.borderline.has(country.cca3)),
      points: scored.points, source: scored.source, share: scored.share, distribution,
    };
    const all = [...results, entry];
    if (all.length === prompts.length) decide(all);
    setResults(all);
    setPending(null);
    setPhase("reveal");
    busy.current = false;
    if (valid) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    if (country) setAnnouncement(`${countryName(country, locale)}: ${t(valid ? "rarefinds.fits" : "rarefinds.noFit")}.`);
  }

  function submit() {
    if (phase !== "answer" || busy.current) return;
    const typed = query.trim();
    if (!typed) return;
    // A merely similar name ("Xyzland" → Estonia) is only locked in when the player picked it.
    if (highlighted && (steered.current || isDirectMatch(highlighted, typed, locale))) { void commit(highlighted); return; }
    const resolution = resolveTyped(typed);
    if (resolution.kind === "country") { void commit(resolution.country); return; }
    if (resolution.kind === "ambiguous") { setNotice({ text: t("rarefinds.ambiguous") }); return; }
    if (resolution.kind === "near") {
      const name = countryName(resolution.country, locale);
      setNotice(used.has(resolution.country.cca3) ? { text: t("rarefinds.alreadyUsed", { name }) } : { text: t("rarefinds.didYouMean", { name }), suggestion: resolution.country });
      return;
    }
    // A misspelling is not an answer: it never costs the prompt.
    setNotice({ text: t("rarefinds.unknown", { text: typed }) });
  }

  function next() {
    if (phase !== "reveal") return;
    if (last) { handOver(); return; }
    setIndex(index + 1);
    setPhase("answer");
    setAnnouncement("");
  }

  function handOver() {
    const outcome = decided.current;
    if (!outcome || reported.current) return;
    reported.current = true;
    const valid = outcome.results.filter((entry) => entry.valid);
    const rarest = valid.length ? valid.reduce((best, entry) => (entry.points > best.points ? entry : best)) : null;
    const detail = [
      rarest?.answer ? t("rarefinds.rarest", { name: nameOf(rarest.answer, locale) }) : t("rarefinds.noneFit"),
      outcome.streak > 1 ? t("rarefinds.streak", { n: outcome.streak }) : "",
    ].filter(Boolean).join(" ");
    onFinish({
      score: outcome.score,
      correct: valid.length,
      total: prompts.length,
      bestStreak: longestValidRun(outcome.results.map((entry) => entry.valid)),
      durationMs: Math.max(500, outcome.endedAt - startedAt),
      countryHits: valid.flatMap((entry) => (entry.answer ? [entry.answer] : [])),
      review: outcome.results.map((entry, position) => {
        const asked = prompts[position];
        // For a miss, the best-known country that would have fitted.
        const shown = getCountryByCca3(entry.valid ? entry.answer! : commonExamples(asked, new Set(), 1)[0])!;
        const name = countryName(shown, locale);
        return {
          key: keyOf(asked), good: entry.valid, subject: t(asked.labelKey), flag: shown.flag,
          answer: entry.valid ? (practice ? name : t("rarefinds.reviewPoints", { name, n: entry.points })) : t("rarefinds.reviewExample", { name }),
          picked: !entry.valid && entry.answer ? nameOf(entry.answer, locale) : undefined,
        };
      }),
      wrap: {
        title: valid.length === prompts.length ? t("rarefinds.titlePerfect") : t("rarefinds.titleDone", { n: valid.length, total: prompts.length }),
        detail, share: practice ? undefined : outcome.share, daily: live,
      },
    });
  }
  useCommitOnLeave(handOver, { hiddenMs: 20_000 });

  // A country already in the tray is no spelling mistake: say so while it is being typed.
  const typedUsed = phase === "answer" && query.trim() && !suggestions.length ? resolveTyped(query) : null;
  const info = notice?.text
    ?? (typedUsed?.kind === "country" && used.has(typedUsed.country.cca3) ? t("rarefinds.alreadyUsed", { name: countryName(typedUsed.country, locale) })
      : query.trim() && !suggestions.length ? t("rarefinds.noMatches")
        : `${t("rarefinds.count", { n: prompt.accepted.size })}${index === 0 && !practice ? ` ${t(live ? "rarefinds.explainLive" : "rarefinds.explainEstimate")}` : ""}`);

  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar
        title={t("games.rare-finds.name")} onExit={() => { if (decided.current) handOver(); else onExit(); }}
        leave={results.length < prompts.length ? { done: results.length, total: prompts.length, practice, challenge } : undefined}
      >
        {!practice && <ScorePill value={score} />}
        <StreakPill value={streak} />
      </GameTopBar>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      <div className="map-stage flex-none! max-lg:h-[calc(100dvh-3.6rem)]! max-lg:min-h-0! max-lg:[grid-template-rows:auto_minmax(0,1fr)_auto]!">
        <div className="area-head relative z-20 flex flex-col">
          <FindsTray results={results} total={prompts.length} open={phase === "reveal" ? null : index} practice={practice} />
          <div key={prompt.id} className="prompt-in motion-reduce:animate-none">
            <p className="mt-2.5 text-sm font-medium leading-tight text-muted-foreground lg:mt-6 lg:text-base">{t("rarefinds.nameOne")}</p>
            <h2 id={promptId} lang={locale} className="mt-0.5 text-balance font-display text-[25px] font-bold leading-[1.1] [overflow-wrap:anywhere] lg:text-[34px]">{promptLabel}</h2>
          </div>

          {phase === "answer" && (
            <form className="mt-2.5 lg:mt-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
              <label htmlFor={`${listId}-input`} className="sr-only">{t("rarefinds.inputLabel")}</label>
              <div className="relative flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    ref={inputRef} id={`${listId}-input`} role="combobox" aria-autocomplete="list" aria-expanded={suggestions.length > 0} aria-controls={listId}
                    aria-activedescendant={highlighted ? `${listId}-${highlighted.cca3}` : undefined} aria-describedby={`${promptId} ${listId}-info`}
                    value={query} placeholder={t("rarefinds.placeholder")} autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done"
                    onChange={(event) => { steered.current = false; setQuery(event.target.value); setActive(0); setNotice(null); setConfirmSkip(false); }}
                    onKeyDown={(event) => {
                      if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestions.length) {
                        event.preventDefault();
                        steered.current = true;
                        setActive((value) => (Math.min(value, suggestions.length - 1) + (event.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
                      }
                      if (event.key === "Escape") { setQuery(""); setActive(0); }
                    }}
                    className="h-12 w-full rounded-xl border border-input bg-card pl-10 pr-3 text-base font-medium text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:h-14"
                  />
                </div>
                <Button type="submit" className="h-12 shrink-0 lg:h-14" disabled={!query.trim()}>{t("rarefinds.lockIn")}</Button>
                {suggestions.length > 0 && (
                  <div id={listId} role="listbox" aria-label={t("rarefinds.suggestions")} className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-[min(19rem,calc(100dvh-17rem))] overflow-y-auto overscroll-contain rounded-2xl bg-card shadow-[0_18px_40px_-16px_oklch(0.2_0.03_255/.5)] ring-1 ring-border">
                    {suggestions.map((country, position) => (
                      <div
                        key={country.cca3} id={`${listId}-${country.cca3}`} role="option" aria-selected={highlighted?.cca3 === country.cca3}
                        onMouseDown={(event) => event.preventDefault()} onClick={() => void commit(country)} onMouseEnter={() => setActive(position)}
                        className={cn("flex min-h-12 cursor-pointer items-center gap-3 border-b border-border/60 px-3.5 py-2 text-[15px] font-semibold last:border-b-0", highlighted?.cca3 === country.cca3 && "bg-primary/12")}
                      >
                        <FlagImage code={country.flag} rounded={false} className="w-8 shrink-0 rounded-[3px]" />
                        <span lang={locale} className="min-w-0 break-words">{countryName(country, locale)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-1.5 flex min-h-11 items-center justify-between gap-2">
                <p id={`${listId}-info`} role="status" className={cn("flex min-w-0 items-center gap-1.5 text-pretty text-[13px] leading-tight lg:text-sm", notice ? "font-medium text-foreground" : "text-muted-foreground")}>
                  {notice && <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />}
                  <span className="min-w-0">{info}</span>
                </p>
                {notice?.suggestion ? (
                  <Button type="button" size="sm" variant="secondary" className="shrink-0 rounded-full px-3.5" onClick={() => void commit(notice.suggestion!)}>{t("rarefinds.useSuggestion")}</Button>
                ) : (
                  <Button type="button" size="sm" variant={confirmSkip ? "danger" : "ghost"} className={cn("shrink-0 whitespace-nowrap rounded-full px-3.5", !confirmSkip && "text-muted-foreground")} onClick={() => { if (confirmSkip) void commit(null); else setConfirmSkip(true); }}>
                    {t(!confirmSkip ? "rarefinds.skip" : practice ? "rarefinds.skipSurePractice" : "rarefinds.skipSure")}
                  </Button>
                )}
              </div>
            </form>
          )}
          {phase === "checking" && (
            <div className="mt-2.5 lg:mt-5">
              <div className="flex h-12 items-center gap-3 rounded-xl bg-foreground/[.06] px-3.5 text-base font-semibold lg:h-14">
                {pending && <FlagImage code={pending.flag} rounded={false} className="w-8 shrink-0 rounded-[3px]" />}
                <span className="min-w-0 flex-1 truncate">{pending ? countryName(pending, locale) : t("rarefinds.skipped")}</span>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
              </div>
              <p className="mt-1.5 flex min-h-11 items-center text-[13px] leading-tight text-muted-foreground lg:text-sm">{t("rarefinds.checking")}</p>
            </div>
          )}
        </div>

        <div className="area-map">
          <FindsMap prompt={prompt} revealed={phase === "reveal"} pick={pick?.cca3 ?? null} valid={result?.valid ?? true} examples={examples} />
        </div>

        <div className={cn("area-panel max-lg:px-4! max-lg:py-0!", phase !== "reveal" && "max-lg:hidden")}>
          {phase !== "reveal" && results.length > 0 && <FindsList results={results} practice={practice} />}
          {result && (
            <>
              <AnswerDock
                key={prompt.id} good={result.valid} last={last} onNext={next} streak={streak} className="max-lg:-mt-5"
                title={result.valid ? t(result.borderline ? "rarefinds.borderline" : "rarefinds.fits") : t(pick ? "rarefinds.noFit" : "rarefinds.skipped")}
                points={practice ? undefined : result.points}
                answer={result.valid && pick ? countryName(pick, locale) : undefined} flag={pick?.flag}
                picked={!result.valid && pick ? { label: countryName(pick, locale), flag: pick.flag } : undefined}
              >
                <Verdict result={result} prompt={prompt} country={pick} first={index === 0} />
                <Examples codes={examples} label={t(result.valid ? "rarefinds.alsoRare" : "rarefinds.wouldFit")} />
                {result.distribution && result.distribution.top.length > (result.valid ? 1 : 0) && (
                  <p className="lg:hidden">
                    {t("rarefinds.topLine", { list: new Intl.ListFormat(locale, { type: "unit" }).format(result.distribution.top.slice(0, 2).map((row) => `${nameOf(row.answer, locale)} ${shareOf(row.count, result.distribution!.total, locale)}`)) })}
                  </p>
                )}
              </AnswerDock>
              {result.distribution && result.distribution.top.length > (result.valid ? 1 : 0) && <TopAnswers distribution={result.distribution} answer={result.valid ? result.answer : null} className="mt-6 hidden lg:block" />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** How rare the pick was, or why it does not count. */
function Verdict({ result, prompt, country, first }: { result: PromptResult; prompt: RarePrompt; country: Country | null; first: boolean }) {
  const { t, locale } = useT();
  if (!country) return null;
  const name = countryName(country, locale);
  const fact = prompt.fact ? t(prompt.fact === "population" ? "rarefinds.factPopulation" : "rarefinds.factArea", { value: formatNumber(prompt.fact === "population" ? country.population : country.area, locale) }) : null;
  if (!result.valid) {
    const reason = whyNot(prompt, country, locale);
    return <p className="font-medium text-foreground">{reason ? t(reason.key, reason.vars) : fact}</p>;
  }
  const tier = t(`rarefinds.tier.${country.difficulty}`);
  const { distribution, share } = result;
  if (result.source !== "live" || share === null || !distribution) {
    return <p><strong className="font-semibold text-foreground">{t("rarefinds.estimated", { tier })}</strong>{result.source === "offline" && <> {t("rarefinds.offline")}</>}{fact && <> {fact}</>}</p>;
  }
  const counts = { count: formatNumber(distribution.count, locale), total: formatNumber(distribution.total, locale), name };
  const pct = formatShare(share, locale);
  const headline = distribution.total <= 1 ? t("rarefinds.firstToday")
    : distribution.count <= 1 ? t("rarefinds.soloToday", { name })
      : distribution.total < PERCENT_FROM ? t("rarefinds.fewToday", counts)
        : t(share <= 0.15 ? "rarefinds.onlyShare" : "rarefinds.shareLine", { pct, name });
  const weight = liveWeight(distribution.total);
  return (
    <p>
      <strong className="font-semibold text-foreground">{headline}</strong>{" "}
      {/* How the score is mixed: on phones only once, the map needs the room. */}
      <span className={cn(!first && "max-lg:hidden")}>{t("rarefinds.mix", { live: formatShare(weight, locale), prior: formatShare(1 - weight, locale), tier })}</span>{fact && <> {fact}</>}
    </p>
  );
}

function Examples({ codes, label }: { codes: readonly string[]; label: string }) {
  const { locale } = useT();
  if (!codes.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>{label}</span>
      {codes.map((cca3) => (
        <span key={cca3} className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <FlagImage code={getCountryByCca3(cca3)!.flag} rounded={false} className="w-5 shrink-0 rounded-[2px]" />
          <span lang={locale}>{nameOf(cca3, locale)}</span>
        </span>
      ))}
    </div>
  );
}

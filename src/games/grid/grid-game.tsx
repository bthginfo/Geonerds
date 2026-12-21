"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, Copy, Dices, Search, Sparkles } from "lucide-react";
import type { PlayHandlers, PlayResult } from "@/components/game/game-shell";
import { GameTopBar, LivesPill, ProgressBar, ScorePill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Modal } from "@/components/ui/modal";
import { COUNTRIES, countryName, getCountryByCca3 } from "@/data/countries";
import { countryAccepted } from "@/games/aliases";
import { normalize } from "@/lib/fuzzy";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sound";
import type { Locale } from "@/lib/types";
import type { GridConstraint } from "./generator";
import { generateGrid, matchesGridConstraint, validateGridEntry } from "./generator";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";

/** Both languages, aliases and spellings without accents ("Holland", "UK", "Cote d'Ivoire"). */
const SEARCH_NAMES = new Map(COUNTRIES.map((country) => [country.cca3, [country.name.en, country.name.de, ...countryAccepted(country)].map(normalize)]));

const MAX_LIVES = { easy: 4, medium: 3, hard: 2 } as const;

function seedFromUrl(): number | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("seed");
  return raw && /^\d+$/.test(raw) ? Number(raw) >>> 0 : null;
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Keeps the address shareable; `null` removes the board so the next run deals a new one. */
function writeSeedToUrl(seed: number | null) {
  const url = new URL(window.location.href);
  if (seed === null) url.searchParams.delete("seed");
  else url.searchParams.set("seed", String(seed));
  window.history.replaceState(null, "", url);
}

export function GridGame({ difficulty, practice, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const [seed, setSeed] = useState(() => seedFromUrl() ?? randomSeed());
  useEffect(() => { writeSeedToUrl(seed); }, [seed]);
  const puzzle = useMemo(() => generateGrid(COUNTRIES, difficulty, seed), [difficulty, seed]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [attempted, setAttempted] = useState<Set<number>>(new Set());
  const [lives, setLives] = useState<number>(MAX_LIVES[difficulty]);
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [locked, setLocked] = useState(false);
  const startedAt = useRef(Date.now());
  const errors = useRef(0);
  const actionLockRef = useRef(false);
  const finishRef = useRef(false);
  const pendingResult = useRef<PlayResult | null>(null);
  const { schedule, clearTimers } = useGameTimeouts();
  const correct = Object.keys(answers).length;

  function finish(nextAnswers: Record<number, string>, nextScore: number) {
    if (finishRef.current) return;
    finishRef.current = true;
    setLocked(true);
    sound.finish();
    // The finished board used to stay in the address, so "Play again" dealt it once more.
    writeSeedToUrl(null);
    pendingResult.current = {
      score: practice ? 0 : Math.max(0, nextScore), correct: Object.keys(nextAnswers).length, total: 9,
      bestStreak: Object.keys(nextAnswers).length, durationMs: Math.max(500, Date.now() - startedAt.current),
      mode: `seed:${seed}${Object.keys(nextAnswers).length === 9 && errors.current === 0 ? ";flawless" : ""}`, countryHits: Object.values(nextAnswers),
    };
    schedule(report, 650);
  }

  /** Hands the finished board over once; also when the player leaves during the closing moment. */
  function report() {
    const result = pendingResult.current;
    if (!result) return;
    pendingResult.current = null;
    onFinish(result);
  }
  useCommitOnLeave(report);

  function submit(cca3: string) {
    if (selected === null || locked || finishRef.current || actionLockRef.current) return;
    actionLockRef.current = true;
    schedule(() => { actionLockRef.current = false; }, 0);
    const used = new Set(Object.values(answers));
    const result = validateGridEntry(puzzle, COUNTRIES, Math.floor(selected / 3), selected % 3, cca3, used, new Set(Object.keys(answers).map(Number)));
    setSelected(null);
    if (result === "deadEnd") {
      haptic.tap();
      setFeedback(t("grid.feedback.deadEnd"));
      return;
    }
    if (result !== "valid") {
      errors.current += 1;
      sound.wrong(); haptic.error();
      setAttempted((current) => new Set(current).add(selected));
      setFeedback(result === "duplicate" ? t("grid.feedback.duplicate") : mismatchText(cca3, selected));
      if (!practice) {
        const nextLives = lives - 1;
        const nextScore = Math.max(0, score - 40);
        setLives(nextLives); setScore(nextScore);
        if (nextLives <= 0) finish(answers, nextScore);
      }
      return;
    }
    sound.correct(); haptic.success();
    const cell = puzzle.cells[selected];
    const firstTry = !attempted.has(selected);
    const earned = practice ? 0 : (difficulty === "hard" ? 140 : difficulty === "medium" ? 110 : 80) + Math.max(0, 80 - cell.candidates.length * 4) + (firstTry ? 30 : 0);
    const nextAnswers = { ...answers, [selected]: cca3 };
    const completeBonus = Object.keys(nextAnswers).length === 9 && !practice ? 250 + lives * 100 : 0;
    const nextScore = score + earned + completeBonus;
    setAnswers(nextAnswers); setScore(nextScore);
    setFeedback(t("grid.feedback.correct"));
    if (Object.keys(nextAnswers).length === 9) finish(nextAnswers, nextScore);
  }

  /** Says which clue failed, so a lost life also teaches something. */
  function mismatchText(cca3: string, index: number) {
    const country = getCountryByCca3(cca3);
    if (!country) return t("grid.feedback.wrong");
    const failed = [puzzle.rows[Math.floor(index / 3)], puzzle.columns[index % 3]].filter((constraint) => !matchesGridConstraint(country, constraint))
      .map((constraint) => locale === "de" ? `„${constraintLabel(constraint, t, locale)}“` : `“${constraintLabel(constraint, t, locale)}”`);
    const name = countryName(country, locale);
    return locale === "de" ? `${name} passt nicht zu ${failed.join(" und ")}.` : `${name} doesn’t match ${failed.join(" or ")}.`;
  }

  function newBoard() {
    if (pendingResult.current) return;
    clearTimers();
    finishRef.current = false;
    actionLockRef.current = false;
    setSelected(null);
    const next = randomSeed();
    setAnswers({}); setAttempted(new Set()); setLives(MAX_LIVES[difficulty]); setScore(0); setFeedback(""); setLocked(false); startedAt.current = Date.now(); errors.current = 0; setSeed(next);
  }

  async function copyBoard() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard_unavailable");
      await navigator.clipboard.writeText(window.location.href);
      setFeedback(t("grid.feedback.copied"));
    } catch {
      setFeedback(locale === "de" ? "Der Link konnte nicht kopiert werden. Teile stattdessen die Adresse aus der Browserleiste." : "The link could not be copied. Share the address from your browser instead.");
    }
  }

  return (
    <div className="geo-workbench flex min-w-0 flex-1 flex-col">
      <GameTopBar title={t("games.grid.name")} onExit={() => { if (pendingResult.current) report(); else onExit(); }} compactMobileTitle>
        <button onClick={copyBoard} className="flex max-[359px]:hidden h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted" aria-label={t("grid.copy")}><Copy className="h-4 w-4" /></button>
        <button onClick={newBoard} className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted" aria-label={t("grid.newBoard")}><Dices className="h-4 w-4" /></button>
        {!practice && <LivesPill lives={lives} max={MAX_LIVES[difficulty]} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={correct / 9} />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-2.5 py-4 sm:px-5 sm:py-7">
        <header className="mb-4 px-1 text-center">
          <div className="text-[11px] font-black uppercase tracking-[.2em] text-cyan-600 dark:text-cyan-400">{t("grid.eyebrow", { seed })}</div>
          <h1 className="mt-1 text-xl font-black sm:text-2xl">{t("grid.title")}</h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{t("grid.subtitle")}</p>
        </header>

        <section className="relative rounded-2xl border border-cyan-500/20 bg-card/95 p-1.5 shadow-xl shadow-cyan-950/5 sm:p-3" aria-label={t("grid.boardLabel")}>
          <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(circle_at_top_right,rgba(34,211,238,.09),transparent_45%)]" />
          <div className="relative grid grid-cols-[4.6rem_repeat(3,minmax(0,1fr))] gap-1.5 sm:grid-cols-[7.5rem_repeat(3,minmax(0,1fr))] sm:gap-2">
            <div className="flex items-center justify-center text-[9px] font-black uppercase tracking-widest text-muted-foreground sm:text-[10px]">{t("grid.cross")}</div>
            {puzzle.columns.map((constraint) => <ConstraintLabel key={constraint.id} constraint={constraint} />)}
            {puzzle.rows.map((constraint, row) => (
              <GridRow key={constraint.id} constraint={constraint} row={row} answers={answers} locked={locked} onSelect={setSelected} />
            ))}
          </div>
        </section>

        <div className="mt-4 min-h-11" aria-live="polite">
          {feedback && <motion.p key={feedback} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-3 py-2.5 text-center text-sm font-bold">{feedback}</motion.p>}
        </div>

        <div className="mt-auto grid grid-cols-3 gap-2 pt-3 text-center text-xs">
          <Stat label={t("grid.filled")} value={`${correct}/9`} />
          <Stat label={t("grid.unique")} value={String(new Set(Object.values(answers)).size)} />
          <Stat label={t("grid.difficulty")} value={t(`difficulty.${difficulty}`)} />
        </div>
      </main>

      <CountryPicker open={selected !== null} onClose={() => setSelected(null)} onSubmit={submit} used={new Set(Object.values(answers))} rowConstraint={selected !== null ? puzzle.rows[Math.floor(selected / 3)] : undefined} columnConstraint={selected !== null ? puzzle.columns[selected % 3] : undefined} />
    </div>
  );
}

function GridRow({ constraint, row, answers, locked, onSelect }: { constraint: GridConstraint; row: number; answers: Record<number, string>; locked: boolean; onSelect: (index: number) => void }) {
  const { locale, t } = useT();
  return <><ConstraintLabel constraint={constraint} />{[0, 1, 2].map((column) => {
    const index = row * 3 + column; const country = getCountryByCca3(answers[index] ?? "");
    return <button key={column} disabled={locked || !!country} onClick={() => onSelect(index)} className={cn("group flex aspect-square min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 sm:min-h-24", country ? "border-emerald-500/50 bg-emerald-500/10 shadow-inner" : "border-dashed border-border bg-background/70 hover:border-cyan-500/60 hover:bg-cyan-500/5")} aria-label={country ? countryName(country, locale) : t("grid.cellEmpty", { row: row + 1, column: column + 1 })}>
      {country ? <><motion.div initial={{ scale: .55, rotate: -8 }} animate={{ scale: 1, rotate: 0 }}><FlagImage code={country.flag} alt="" className="w-9 shadow sm:w-12" /></motion.div><span lang={locale} className="line-clamp-2 w-full px-0.5 text-[10px] font-bold leading-tight [hyphens:auto] [overflow-wrap:anywhere] sm:text-xs">{countryName(country, locale)}</span><Check className="hidden h-3 w-3 text-emerald-500 sm:block" /></> : <Sparkles className="h-4 w-4 text-muted-foreground/30 group-hover:text-cyan-500" />}
    </button>;
  })}</>;
}

function constraintLabel(constraint: GridConstraint, t: (key: string, vars?: Record<string, string | number>) => string, locale: Locale): string {
  if (constraint.kind === "border") return t("grid.constraint.border", { country: countryName(getCountryByCca3(constraint.value)!, locale) });
  if (constraint.kind === "region" || constraint.kind === "subregion") return t(`grid.geo.${constraint.value}`);
  return t(`grid.constraint.${constraint.kind}.${constraint.value}`);
}

function ConstraintLabel({ constraint }: { constraint: GridConstraint }) {
  const { t, locale } = useT();
  const label = constraintLabel(constraint, t, locale);
  return <div title={label} lang={locale} className="flex min-h-14 items-center justify-center rounded-lg border border-border/70 bg-muted/35 px-1 text-center text-[11px] font-extrabold leading-[1.15] text-foreground [hyphens:auto] [overflow-wrap:anywhere] sm:min-h-20 sm:px-2 sm:text-xs">{label}</div>;
}

function CountryPicker({ open, onClose, onSubmit, used, rowConstraint, columnConstraint }: { open: boolean; onClose: () => void; onSubmit: (code: string) => void; used: Set<string>; rowConstraint?: GridConstraint; columnConstraint?: GridConstraint }) {
  const { t, locale } = useT(); const [query, setQuery] = useState("");
  const term = normalize(query);
  const countries = useMemo(() => COUNTRIES.filter((country) => country.independent && (!term || SEARCH_NAMES.get(country.cca3)!.some((name) => name.includes(term)))).sort((a, b) => countryName(a, locale).localeCompare(countryName(b, locale))).slice(0, 40), [locale, term]);
  return <Modal open={open} onClose={onClose} title={t("grid.pickerTitle")} className="sm:max-w-lg">
    {rowConstraint && columnConstraint && <div className="mb-4"><p className="mb-2 text-xs leading-relaxed text-muted-foreground">{locale === "de" ? "Deine Antwort muss beide Bedingungen erfüllen:" : "Your answer must match both clues:"}</p><div className="grid grid-cols-2 gap-2"><ConstraintLabel constraint={rowConstraint} /><ConstraintLabel constraint={columnConstraint} /></div></div>}
    <label className="relative block"><span className="sr-only">{t("grid.searchPlaceholder")}</span><Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden /><input autoFocus data-autofocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("grid.searchPlaceholder")} className="h-11 w-full rounded-xl border border-border bg-background pl-10 pr-3 text-base outline-none focus:ring-2 focus:ring-cyan-500" /></label>
    <p className="mt-2 text-xs text-muted-foreground">{t("grid.searchHint")}</p>
    <div className="mt-3 grid max-h-[52vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
      {countries.map((country) => <button key={country.cca3} disabled={used.has(country.cca3)} onClick={() => { setQuery(""); onSubmit(country.cca3); }} className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-left transition hover:border-cyan-500/50 disabled:opacity-35"><FlagImage code={country.flag} alt="" className="w-8 shrink-0" /><span className="truncate text-sm font-bold">{countryName(country, locale)}</span>{used.has(country.cca3) && <Check className="ml-auto h-4 w-4" />}</button>)}
      {!countries.length && <p className="col-span-full py-8 text-center text-sm text-muted-foreground">{t("grid.noResults")}</p>}
    </div>
  </Modal>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-border bg-card px-2 py-2"><div className="font-black tabular-nums">{value}</div><div className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div></div>; }

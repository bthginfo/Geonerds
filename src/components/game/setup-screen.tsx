"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, BookOpen, Check, CircleHelp, Flame, Loader2, Play, Trophy } from "lucide-react";
import type { GameConfig } from "@/games/registry";
import type { Difficulty } from "@/lib/types";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { GameArt } from "@/components/home/game-art";
import { AdastraSetupPhoto } from "@/components/community/adastra-feature";
import { cn, formatNumber } from "@/lib/utils";
import { LEVEL_HINTS } from "@/games/level-hints";
import { gameStyle } from "@/games/look";
import { readDailyRecord, type DailyRecord } from "@/games/puzzle-kit";
import { GameHelpContent } from "./game-help";
import { howToParts } from "./how-to-text";
import { isPuzzle, type SetupValues } from "./setup-memory";

const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard"];
const SEGMENT = "geo-segment min-h-11 px-1.5 text-sm font-semibold leading-tight";

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      {children}
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}

const ROUND = "flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** The page before a game: picture and intro on one side, choices and the start bar on the other. */
export function SetupFrame({ config, back, onHelp, intro, label, children, bar }: {
  config: GameConfig;
  back: { href: string; label: string };
  onHelp: () => void;
  intro: React.ReactNode;
  /** Names the section with the choices. */
  label: string;
  children: React.ReactNode;
  bar: React.ReactNode;
}) {
  const { t } = useT();
  return (
    <div className="game-scope play-ground flex flex-1 flex-col" style={gameStyle(config.id)}>
      <div className="mx-auto grid w-full max-w-5xl flex-1 content-start flat:max-lg:grid-cols-[minmax(0,1fr)_minmax(19rem,1fr)] flat:max-lg:pl-[env(safe-area-inset-left)] flat:max-lg:pr-[env(safe-area-inset-right)] lg:grid-cols-[minmax(0,1.15fr)_minmax(22rem,1fr)] lg:items-start lg:gap-10 lg:px-5 lg:py-10">
        <div className="min-w-0">
          <div className="relative">
            <GameArt game={config} eager sizes="(min-width: 1024px) 560px, 100vw" className="aspect-[16/10] max-h-[38dvh] min-h-44 w-full lg:max-h-none lg:rounded-[28px]" />
            <div className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex justify-between">
              <Link href={back.href} aria-label={back.label} className={ROUND}><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
              <button type="button" onClick={onHelp} aria-label={t("nav.howto")} className={ROUND}><CircleHelp className="h-5 w-5" aria-hidden /></button>
            </div>
          </div>
          <div className="px-4 pt-4 lg:px-1 lg:pt-6">{intro}</div>
        </div>
        <div className="flex min-w-0 flex-col lg:sticky lg:top-8 lg:rounded-[28px] lg:bg-card lg:p-6 lg:shadow-[0_18px_44px_-26px_oklch(0.2_0.03_255/.5)] lg:ring-1 lg:ring-inset lg:ring-border/60">
          <section className="space-y-4 px-4 pb-6 pt-5 lg:p-0" aria-label={label}>{children}</section>
          <div className="geo-glass sticky bottom-0 z-10 mt-auto border-t border-border/60 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 lg:static lg:mt-6 lg:border-0 lg:bg-none lg:p-0 lg:shadow-none lg:[backdrop-filter:none]">
            <div className="mx-auto flex max-w-xl gap-2.5">{bar}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Cover, a short word on the game, the choices, and one bar to start. */
export function SetupScreen({ config, values, onChange, best, streak, firstTime, waiting = false, onStart }: {
  config: GameConfig;
  values: SetupValues;
  onChange: (change: Partial<SetupValues>) => void;
  best: number;
  streak: number;
  /** Never played here: explain the game right away. */
  firstTime: boolean;
  /** As sent with the page: the buttons work as soon as the script has taken over. */
  waiting?: boolean;
  onStart: (practice: boolean) => void;
}) {
  const { t, locale } = useT();
  const de = locale === "de";
  const pathname = usePathname();
  const [help, setHelp] = useState(false);
  const { id } = config;
  const puzzle = isPuzzle(config);
  const { difficulty, mode, roundCount, timed, variant } = values;
  const [today, setToday] = useState<DailyRecord | null>(null);
  useEffect(() => setToday(puzzle ? readDailyRecord(id, difficulty) : null), [puzzle, id, difficulty]);
  const again = variant === "daily" && today
    ? (de ? `Heute schon gespielt: ${formatNumber(today.score, locale)} Punkte. Beim Wiederholen bleibt dieses Ergebnis stehen.` : `Already played today: ${formatNumber(today.score, locale)} points. Playing it again keeps this result.`)
    : undefined;

  return (
    <SetupFrame
      config={config} back={{ href: localizedHref("/", pathname), label: t("nav.home") }} onHelp={() => setHelp(true)} label={de ? "Spiel einrichten" : "Set up the game"}
      intro={(
        <>
            <h1 className="text-balance font-display text-[2.1rem] font-bold leading-[1.02] sm:text-4xl lg:text-5xl">{t(`games.${id}.name`)}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground lg:text-base">{t(`games.${id}.short`)}</p>
            {(best > 0 || streak > 0) && (
              <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
                {best > 0 && <span className="inline-flex items-center gap-1.5"><Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />{de ? "Bestwert" : "Best"} {formatNumber(best, locale)}</span>}
                {streak > 0 && <span className="inline-flex items-center gap-1.5 text-orange-700 dark:text-orange-300"><Flame className="h-4 w-4 fill-current" aria-hidden />{de ? `${streak} ${streak === 1 ? "Tag" : "Tage"} in Folge` : `${streak}-day streak`}</span>}
              </p>
            )}
            {firstTime && (
              <button type="button" data-first-time onClick={() => setHelp(true)} className="mt-4 block w-full rounded-2xl bg-primary/8 px-4 py-3 text-left text-sm leading-relaxed ring-1 ring-inset ring-primary/15 transition-colors hover:bg-primary/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:hidden">
                <span className="line-clamp-4">{howToParts(t(`howto.${id}`)).lead}</span>
                <span className="mt-1 block font-semibold text-primary">{de ? "Ganze Anleitung" : "Full instructions"}</span>
              </button>
            )}
        </>
      )}
      bar={(
        <>
          <Button variant="secondary" size="lg" className="shrink-0 rounded-2xl px-4 sm:px-5" title={t("setup.practice.desc")} disabled={waiting} onClick={() => onStart(true)}><BookOpen className="h-5 w-5" aria-hidden />{de ? "Üben" : "Practice"}</Button>
          <Button size="lg" data-start className="min-w-0 flex-1 rounded-2xl text-lg shadow-lg shadow-primary/25" disabled={waiting} aria-busy={waiting || undefined} onClick={() => onStart(false)}>{waiting ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden /> : <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden />}{t("common.play")}</Button>
        </>
      )}
    >
            {config.variants && (puzzle ? (
              <Row label={t(config.variants.labelKey)} hint={again ?? t(`puzzle.${variant}.desc`)}>
                <div className="geo-segmented grid grid-cols-2 gap-1">
                  {config.variants.options.map((v) => <button key={v} type="button" aria-pressed={variant === v} onClick={() => onChange({ variant: v })} className={SEGMENT}>{v === "daily" && today && <Check className="mr-1 inline h-4 w-4 align-[-3px] text-success" strokeWidth={3} aria-label={de ? "Heute gespielt:" : "Played today:"} />}{t(`scope.${v}`)}</button>)}
                </div>
              </Row>
            ) : (
              <Row label={t(config.variants.labelKey)}>
                <div className={config.variants.options.length > 3 ? "grid grid-cols-3 gap-1.5" : "geo-segmented grid auto-cols-fr grid-flow-col gap-1"}>
                  {config.variants.options.map((v) => (
                    <button key={v} type="button" aria-pressed={variant === v} onClick={() => onChange({ variant: v })}
                      className={config.variants!.options.length > 3 ? cn("min-h-11 rounded-xl px-2 text-sm font-semibold transition-colors", variant === v ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground") : SEGMENT}>
                      {t(`scope.${v}`)}
                    </button>
                  ))}
                </div>
              </Row>
            ))}
            {config.supportsDifficulty && (
              <Row label={t("common.difficulty")} hint={LEVEL_HINTS[id]?.[locale][difficulty] ?? t(id === "adastra" ? `adastra.difficulty.${difficulty}` : `difficulty.${difficulty}.desc`)}>
                <div className="geo-segmented grid grid-cols-3 gap-1">{DIFFICULTIES.map((d) => <button key={d} type="button" aria-pressed={difficulty === d} onClick={() => onChange({ difficulty: d })} className={SEGMENT}>{t(`difficulty.${d}`)}</button>)}</div>
              </Row>
            )}
            {config.modes && config.modes.length > 1 && (
              <Row label={t("common.mode")}>
                <div className="geo-segmented grid grid-cols-2 gap-1">{config.modes.map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => onChange({ mode: m })} className={SEGMENT}>{t(`mode.${m}`)}</button>)}</div>
              </Row>
            )}
            {config.countOptions && !(config.timerSetsLength && timed) && (
              <Row label={t("setup.rounds")}>
                <div className="geo-segmented grid gap-1" style={{ gridTemplateColumns: `repeat(${config.countOptions.length}, minmax(0, 1fr))` }}>
                  {config.countOptions.map((n) => <button key={n} type="button" aria-pressed={roundCount === n} onClick={() => onChange({ roundCount: n })} className={SEGMENT}>{n === 0 ? t(id === "adastra" ? "adastra.allPhotos" : "setup.all") : n}</button>)}
                </div>
              </Row>
            )}
            {config.supportsTimed && (
              <SwitchRow label={t("setup.timed")} hint={t(config.timedHintKey ?? "setup.timed.desc")} on={timed} onChange={(on) => onChange({ timed: on })} className="rounded-2xl bg-muted/70" />
            )}
            {id === "adastra" && <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary">{de ? "Bildvorschau ansehen" : "See photo preview"}</summary><AdastraSetupPhoto /></details>}
      <Modal game={id} open={help} onClose={() => setHelp(false)} title={t(`games.${id}.name`)}>
        <GameHelpContent gameId={id} />
        <Button className="mt-4 w-full" onClick={() => setHelp(false)}>{t("common.gotIt")}</Button>
      </Modal>
    </SetupFrame>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Flame, Lightbulb, RotateCcw, Undo2 } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill } from "@/components/game/hud";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BoardMap } from "./board-map";
import { makeRun, type Round } from "./generator";
import type { Box } from "./layout";
import { countBits, members } from "./lights";
import { FRESH, POINTS, active, askHint, darkAfter, restart, tapOn, undo, type Game } from "./play";
import { REGIONS } from "./regions";
import css from "./stage.module.css";
import { STEP } from "./scene";
import { lampSound } from "./sounds";
import { OWN_NAMES, TEXTS } from "./texts";
import { useLampRun } from "./use-run";

const nameOf = (code: string, locale: Locale) => OWN_NAMES[locale][code]?.full ?? countryName(getCountryByCca3(code)!, locale);
/** From the last lamp until the result of the map appears. */
const FEAST = 1450;

const TOOL = "flex min-h-13 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-[#3a318b]/70 px-1 text-[13px] font-semibold leading-none text-white transition-[background-color,opacity] hover:bg-[#4a40a6] active:bg-[#5449b4] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-[#3a318b]/70 lg:min-h-15 lg:text-sm";

export function SeaOfLightsGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const x = TEXTS[locale];
  const reduced = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [dealt] = useState(() => makeRun(handlers.difficulty, seed, handlers.recent));
  const rounds = usePracticeRounds(dealt, (round) => round.key);
  const run = useLampRun(handlers, rounds.length, locale, t("games.sea-of-lights.name"));
  const [index, setIndex] = useState(0);
  const [game, setGame] = useState<Game>(FRESH);
  const [docked, setDocked] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  const [free, setFree] = useState<Box | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const gap = useRef<HTMLDivElement>(null);

  const round = rounds[index], board = round.board, region = REGIONS[board.id][locale];
  const names = useMemo(() => board.codes.map((code) => nameOf(code, locale)), [board, locale]);
  const mapNames = useMemo(() => board.codes.map((code, i) => OWN_NAMES[locale][code]?.map ?? [names[i]]), [board, names, locale]);
  const dark = darkAfter(round, game.taps), powder = active(game.taps), all = board.codes.length, lit = all - countBits(dark);
  const solved = dark === 0;
  const { begin } = run;

  useEffect(() => {
    begin();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [begin]);

  // The map lies under everything; the board is drawn into the gap that question and buttons leave.
  useEffect(() => {
    const measure = () => {
      const outer = stage.current?.getBoundingClientRect(), inner = gap.current?.getBoundingClientRect();
      if (outer && inner) setFree([inner.left - outer.left + 14, inner.top - outer.top + 18, inner.right - outer.left - 14, inner.bottom - outer.top - 12]);
    };
    const observer = new ResizeObserver(measure);
    for (const element of [stage.current, gap.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const change = useCallback((next: Game, now: Round) => {
    setGame(next);
    if (darkAfter(now, next.taps) !== 0) return;
    run.add({ key: now.key, region: REGIONS[now.board.id][locale].name, taps: next.taps.length, par: now.par, hints: next.hints, countries: members(active(next.taps)).map((i) => now.board.codes[i]) });
    haptic.success();
  }, [run, locale]);
  const tap = (country: number) => { if (solved) { setDocked(true); return; } haptic.tap(); change(tapOn(game, country), round); };
  const back = () => { if (!solved && game.taps.length) { haptic.tap(); setGame(undo(game)); } };
  const again = () => { if (!solved && game.taps.length) { haptic.tap(); setGame(restart(game)); } };
  const help = () => { if (!solved) { haptic.tap(); setFocus(null); setGame(askHint(game, round)); } };
  const next = () => {
    if (index + 1 >= rounds.length) { run.finish(); return; }
    setIndex(index + 1); setGame(FRESH); setDocked(false); setFocus(null);
  };

  /** The last tap runs through the map first, then the light. */
  const wait = solved && game.origin !== null ? (round.neighbours[game.origin].length + 1) * STEP + 140 : 0;
  useEffect(() => {
    if (!solved || docked) return;
    lampSound.feast(reduced ? 0.15 : wait / 1000);
    const timer = setTimeout(() => setDocked(true), reduced ? 900 : wait + FEAST);
    return () => clearTimeout(timer);
  }, [solved, docked, wait, reduced]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || document.querySelector('[role="dialog"]')) return;
      const key = event.key.toLowerCase();
      if (key === "u" || key === "backspace") back(); else if (key === "r") again(); else if (key === "h") help(); else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __seaOfLights?: unknown }).__seaOfLights = { round, dark, game };
  }, [round, dark, game]);

  const used = game.taps.length, named = focus ?? game.hint ?? game.taps.at(-1) ?? null;
  /** Read aloud after every change, but not while somebody only looks around. */
  const told = game.hint !== null ? `${x.next}: ${names[game.hint]}` : game.origin === null && !used ? "" : [used ? names[game.taps[used - 1]] : "", x.taps(used), x.count(lit, all)].filter(Boolean).join(". ");

  return (
    <div className="dark night-ground flex flex-1 flex-col text-foreground">
      <GameTopBar title={t("games.sea-of-lights.name")} onExit={handlers.onExit} leave={run.leave}>
        <RoundPill current={index + 1} total={rounds.length} />
        {!handlers.practice && <ScorePill value={run.score} />}
      </GameTopBar>
      <ProgressBar value={(index + (solved ? 1 : 0)) / rounds.length} />
      <div ref={stage} className={cn(css.stage, docked && css.docked)}>
        <BoardMap
          round={round} dark={dark} powder={powder} origin={game.origin} hint={game.hint} lines={handlers.difficulty === "easy"} focus={focus} onFocus={setFocus} onTap={tap}
          playing={!solved} feast={solved ? wait : null} free={free} reduced={reduced} title={x.ask(region.ask)} mapNames={mapNames}
          describe={(i) => x.lamp(names[i], (dark & (1 << i)) === 0, round.neighbours[i].map((other) => names[other]))}
        />
        <div aria-hidden className={css.side} />
        <div ref={gap} aria-hidden className={css.gap} />
        <p className={css.credit}>{x.credit}</p>
        <header className={css.ask}>
          <h1 className="font-display font-bold text-white">{x.ask(region.ask)}</h1>
          <p className="text-[#cfc8ff]">{index === 0 ? x.rule : x.goal(round.par)}</p>
        </header>
        <div className={css.tools}>
          <p className={cn(css.status, named !== null && names[named].length > 22 && css.long)}>
            {named === null ? <span>{x.pick}</span>
              : game.hint === named && focus === null ? <><span>{x.next}</span><span className={css.colon}>: </span><b>{names[named]}</b></>
                : <><b>{names[named]}</b><span className={css.colon}>: </span><span>{x.switches(round.neighbours[named].length + 1)}</span></>}
          </p>
          <div className={css.row}>
            <div role="img" aria-label={x.tapsOf(used, round.par)} className="min-w-[5.4rem] shrink-0 lg:flex lg:items-center lg:gap-3">
              <div className="flex items-center">{Array.from({ length: round.par }, (_, i) => <Flame key={i} aria-hidden className={cn("-ml-0.5 h-[18px] w-[18px] first:ml-0 lg:h-6 lg:w-6", i < used ? "fill-[#ffb43d] text-[#ffb43d]" : "text-[#8f86d6]")} strokeWidth={2.2} />)}</div>
              <span className="mt-0.5 block text-[13px] font-semibold leading-4 text-[#cfc8ff] lg:mt-0 lg:text-[15px]">{x.taps(used)}</span>
            </div>
            <div className="flex flex-1 gap-2">
              <button type="button" onClick={back} aria-disabled={!used} aria-keyshortcuts="U" className={TOOL}><Undo2 className="h-5 w-5" aria-hidden />{x.undo}</button>
              <button type="button" onClick={again} aria-disabled={!used} aria-keyshortcuts="R" className={TOOL}><RotateCcw className="h-5 w-5" aria-hidden />{x.restart}</button>
              <button type="button" onClick={help} aria-label={handlers.practice ? x.hint : x.hintCost(POINTS.hint * DIFFICULTY_MULTIPLIER[handlers.difficulty])} aria-keyshortcuts="H" className={TOOL}><Lightbulb className="h-5 w-5" aria-hidden />{x.hint}</button>
            </div>
          </div>
        </div>
        {docked && (
          <div className={css.dock}>
            <AnswerDock good title={x.done} points={run.last} last={index + 1 >= rounds.length} nextLabel={index + 1 >= rounds.length ? undefined : x.nextBoard} onNext={next}
              answer={game.hints ? x.helped(used) : used <= round.par ? x.shortest(round.par) : x.longer(used, round.par)}>
              <p className="leading-snug lg:text-[15px] lg:leading-normal">{region.fact}</p>
            </AnswerDock>
          </div>
        )}
        <p className="sr-only" role="status" aria-live="polite">{told}</p>
      </div>
    </div>
  );
}

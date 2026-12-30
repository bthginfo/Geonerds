"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Check, Minus, Plus, X } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import { usePracticeRounds } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ProgressBar, RoundPill, ScorePill, StreakPill } from "@/components/game/hud";
import { countryName, getCountryByCca3 } from "@/data/countries";
import type { Spot, World } from "@/games/jigsaw/region";
import { useSize } from "@/games/jigsaw/region-map";
import { useRunLog } from "@/games/season-kit";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { newRunSeed } from "@/lib/random";
import { cn } from "@/lib/utils";
import { Atlas } from "./atlas";
import { keyOf, periodOf, type Ghost } from "./ghosts";
import { sizeOfName, sizeOfTalk, whole } from "./headline";
import { hintFor } from "./hint";
import { LandButtons } from "./land-buttons";
import { CORNER_DOCK, layoutFor } from "./layout";
import { OilPill } from "./oil-pill";
import { KOSOVO, overseasFrance } from "./plane";
import { oilFor, pointsFor } from "./points";
import { planRun } from "./run";
import { ghostSound } from "./sounds";
import { GhostStage, type Status } from "./stage";
import { TEXTS } from "./texts";
import { isGood, missing, oilLeft, startTurn, tapLand, type Turn } from "./turn";

/** A remark of the ghost stays for so long before its question comes back. */
const REMARK_MS = 4500;
const DOCK_MS = 1350, DOCK_CALM_MS = 300;
/** After so many mistakes practice shows the way. */
const HELP_AFTER = 3;

interface Remark { text: string; tone: "right" | "wrong" | "plain" }

const statusOf = (turn: Turn): Status => ({
  taps: turn.taps, last: turn.last, found: turn.found, wrong: turn.wrong, also: turn.also, end: turn.end,
  oil: turn.practice ? 1 : oilLeft(turn) / oilFor(turn.ghost), hint: turn.practice && turn.wrong.length >= HELP_AFTER,
});

export function GhostNight({ handlers, world }: { handlers: PlayHandlers; world: World }) {
  const { t, locale } = useT(), x = TEXTS[locale], { difficulty, practice } = handlers;
  const calm = useReducedMotion() ?? false;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  const [planned] = useState(() => planRun(difficulty, seed, handlers.recent));
  const run = usePracticeRounds(planned, keyOf), total = run.length;
  const [atlas] = useState(() => new Atlas(world, difficulty, locale, seed));
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(() => startTurn(run[0], practice));
  const [remark, setRemark] = useState<Remark | null>(null);
  const [toast, setToast] = useState<string | null>(practice ? x.firstPractice : x.firstTap);
  const [gained, setGained] = useState(0);
  const [docked, setDocked] = useState(false);
  const [places, setPlaces] = useState<ReadonlyMap<string, Spot>>(() => new Map());
  const [root, size] = useSize<HTMLDivElement>(), [bar, barSize] = useSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<GhostStage | null>(null);
  const heading = useRef<HTMLHeadingElement>(null), dock = useRef<HTMLDivElement>(null);
  const hits = useRef<string[]>([]), slips = useRef(0);
  /** The turn as the last tap left it. Two quick taps can come before the picture has been drawn again. */
  const now = useRef(turn);
  const log = useRunLog({
    ...handlers,
    onFinish: (result) => {
      // The result screen calls ten out of ten flawless, but some of the ghosts may have come home the long way round.
      const title = slips.current && result.total > 2 && result.correct === result.total ? x.allHome : undefined;
      handlers.onFinish({ ...result, countryHits: [...new Set(hits.current)], wrap: result.wrap && { ...result.wrap, title } });
    },
  }, total, { name: t("games.ghost-countries.name"), icon: "👻" });

  const { ghost } = turn, words = ghost[locale], we = Boolean(ghost.we), many = ghost.today.length > 1;
  const scene = atlas.scene(ghost);
  const layout = useMemo(() => (size && barSize ? layoutFor(size, barSize.height, difficulty === "easy") : null), [size, barSize, difficulty]);
  const nameOf = (code: string) => {
    if (code === KOSOVO) return "Kosovo";
    const overseas = code === "FRA" ? overseasFrance(scene.plane) : null;
    if (overseas) return x.overseas[overseas];
    const country = getCountryByCca3(code);
    return country ? countryName(country, locale) : code;
  };

  const settle = (next: Turn) => {
    const good = isGood(next), home = next.end === "home";
    const points = practice ? 0 : pointsFor({ ghost, found: next.found.length, wrong: next.wrong.length, home, streakBefore: log.streak, difficulty });
    const names = ghost.today.map(nameOf);
    setGained(points);
    setRemark(null);
    hits.current.push(...next.found);
    slips.current += next.wrong.length;
    log.add({
      key: keyOf(ghost), good, points, subject: words.name,
      answer: names.length > 6 ? x.manyCountries(names.length, names[0], names[names.length - 1]) : x.list(names),
      flag: many ? undefined : getCountryByCca3(ghost.today[0])?.flag, picked: good || !next.wrong.length ? undefined : x.list(next.wrong.map(nameOf)),
    });
    if (home) ghostSound.sigh(); else ghostSound.out();
  };

  const pick = (code: string) => {
    if (now.current.end) return;
    const next = tapLand(now.current, code), left = missing(next).length, name = nameOf(code);
    now.current = next;
    setTurn(next);
    setToast(null);
    if (next.end) { settle(next); return; }
    switch (next.last?.kind) {
      case "found": ghostSound.piece(next.found.length); haptic.success(); setRemark({ text: x.yes(name, left), tone: "right" }); break;
      case "also": ghostSound.piece(next.found.length); haptic.tap(); setRemark({ text: x.also(name, left), tone: "right" }); break;
      case "again": haptic.tap(); setRemark({ text: next.found.includes(code) ? x.alreadyFound(name) : x.alreadyWrong(name), tone: "plain" }); break;
      case "wrong": {
        const hint = difficulty === "hard" ? null : hintFor(scene.plane, next, code);
        ghostSound.fright(); haptic.error();
        setRemark({ text: !hint ? x.no(name) : (hint.close ? x.noClose : x.noFurther)(name, hint.wind), tone: "wrong" });
      }
    }
  };

  const next = () => {
    if (log.complete) { log.finish(); return; }
    const following = run[index + 1];
    now.current = startTurn(following, practice);
    setIndex(index + 1);
    setTurn(now.current);
    setDocked(false); setRemark(null); setToast(following.boss && !practice ? x.last(oilFor(following)) : null);
    ghostSound.appear(Boolean(following.boss));
  };

  // The stage lives as long as the run and always calls the latest functions.
  const live = useRef({ pick, nameOf });
  useEffect(() => { live.current = { pick, nameOf }; });
  const zoomedText = x.zoomed;
  useEffect(() => {
    if (!canvas.current) return;
    const made = new GhostStage(canvas.current, {
      calm, nameOf: (code) => live.current.nameOf(code), onPick: (code) => live.current.pick(code),
      onZoomed: () => setToast(zoomedText), onSettled: () => setPlaces(made.places()), onTickle: () => { ghostSound.giggle(); haptic.tap(); },
    });
    stage.current = made;
    return () => { made.dispose(); stage.current = null; };
  }, [calm, zoomedText]);
  useEffect(() => { if (size && layout) stage.current?.arrange(size, layout); }, [size, layout, calm, zoomedText]);
  useEffect(() => { stage.current?.show(scene); }, [scene, calm, zoomedText]);
  useEffect(() => { stage.current?.play(statusOf(turn)); }, [turn, calm, zoomedText]);
  useEffect(() => { if (docked && dock.current) stage.current?.setDock(dock.current.offsetHeight); }, [docked]);

  const { begin } = log, shown = Boolean(layout);
  useEffect(() => { if (shown) begin(); }, [shown, begin]);
  useEffect(() => { if (shown && !document.querySelector('[role="dialog"]')) heading.current?.focus({ preventScroll: true }); }, [index, shown]);

  const { end } = turn;
  useEffect(() => {
    if (!end) return;
    const timer = window.setTimeout(() => setDocked(true), calm ? DOCK_CALM_MS : DOCK_MS);
    return () => window.clearTimeout(timer);
  }, [end, calm]);
  // Drawing the next map takes a moment: that is best spent while the player reads.
  const following: Ghost | undefined = run[index + 1];
  useEffect(() => {
    if (!docked || !following) return;
    const timer = window.setTimeout(() => atlas.scene(following), 350);
    return () => window.clearTimeout(timer);
  }, [docked, following, atlas]);
  useEffect(() => {
    if (!remark) return;
    const timer = window.setTimeout(() => setRemark(null), REMARK_MS);
    return () => window.clearTimeout(timer);
  }, [remark]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "+" || event.key === "=") stage.current?.zoomBy(1.6);
      else if (event.key === "-") stage.current?.zoomBy(1 / 1.6);
      // From anywhere the arrow keys lead into the map.
      else if (event.key.startsWith("Arrow")) { event.preventDefault(); document.querySelector<HTMLElement>('[data-lands] [tabindex="0"]')?.focus({ preventScroll: true }); }
    };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", onKey); };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __ghosts?: unknown }).__ghosts = { stage: stage.current, run, pick: (code: string) => live.current.pick(code) };
  });

  const good = isGood(turn), gone = missing(turn).map(nameOf), home = turn.end === "home";
  const answer = home ? (ghost.today.length > 4 ? x.foundMany(ghost.today.length) : x.list(ghost.today.map(nameOf)))
    : !many ? nameOf(ghost.today[0]) : gone.length > 3 ? x.missingMany(gone.length) : x.missing(x.list(gone));
  const question = words.ask ?? (many ? (turn.found.length ? x.leftOf(gone.length, ghost.today.length) : x.askMany(ghost.today.length)) : x.ask[ghost.ask](we));
  const line = x.was(words.as ?? words.name, we);
  const chrome = "grid h-11 w-11 place-items-center text-foreground transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white";

  return (
    <div ref={root} className="dark fixed inset-0 z-[45] select-none overflow-hidden bg-[#14174a] text-foreground">
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full touch-none" />
      <LandButtons
        key={index} plane={scene.plane} places={places} label={x.map} onFocus={(code) => stage.current?.focus(code)} onPick={(code) => stage.current?.choose(code)}
        labelOf={(code, { index: i, all, part }) => (turn.found.includes(code) || turn.also.includes(code) ? x.landFound(nameOf(code)) : turn.wrong.includes(code) ? x.landWrong(nameOf(code)) : turn.end ? nameOf(code) : x.land(i, all, part))}
      />
      <div ref={bar} className="relative z-30 pt-[env(safe-area-inset-top,0px)]">
        <GameTopBar title={t("games.ghost-countries.name")} onExit={handlers.onExit} leave={log.leave}>
          <RoundPill current={index + 1} total={total} />
          {!practice && <OilPill left={oilLeft(turn)} most={oilFor(ghost)} label={x.oil(oilLeft(turn), oilFor(ghost))} />}
          <StreakPill value={log.streak} />
          {!practice && <ScorePill value={log.score} />}
        </GameTopBar>
        <ProgressBar value={log.marks.length / total} />
      </div>

      {layout && (
        <>
          <div
            className={cn("pointer-events-none absolute z-10 flex flex-col", !layout.nest ? "text-center" : "text-left", layout.place === "above" && layout.nest && "justify-center")}
            style={{ left: layout.words.x, top: layout.words.y, width: layout.words.w, height: layout.words.h }}
          >
            <h2 ref={heading} tabIndex={-1} className={cn("text-balance font-display font-bold text-white outline-none", sizeOfName(line, layout), "leading-[1.12]")}>{line}</h2>
            <p role="status" aria-live="polite" className={cn("mt-1", sizeOfTalk(layout), "leading-snug", remark ? "font-semibold text-white" : "text-violet-100")}>
              {remark && remark.tone !== "plain" && <span className={cn("mr-1.5 inline-grid h-[1.2em] w-[1.2em] place-items-center rounded-full align-[-0.2em]", remark.tone === "right" ? "bg-success text-emerald-950" : "bg-danger text-red-950")}>{remark.tone === "right" ? <Check className="h-[.85em] w-[.85em]" strokeWidth={3.4} aria-hidden /> : <X className="h-[.85em] w-[.85em]" strokeWidth={3.4} aria-hidden />}</span>}
              {remark?.text ?? whole(turn.end ? periodOf(words) : `${periodOf(words)} ${question}`)}
              {remark?.tone === "wrong" && !practice && <span className="sr-only"> {x.oilLeft(oilLeft(turn))}</span>}
            </p>
          </div>

          {toast && !turn.end && (
            <div role="status" className="dock-in pointer-events-none absolute z-10 flex justify-center" style={{ left: layout.hint.x, width: layout.hint.w, bottom: (size?.height ?? 0) - layout.hint.y - layout.hint.h }}>
              <p className="max-w-[26rem] text-balance rounded-2xl bg-[#120a2c]/90 px-3.5 py-2 text-center text-sm font-medium leading-snug text-white">{whole(toast)}</p>
            </div>
          )}
          <p className={cn("pointer-events-none absolute bottom-2 left-3 text-xs text-violet-200/90 [text-shadow:0_0_4px_#100a28]", docked && layout.dock !== "column" && "invisible")}>{x.credit}</p>
          <div className={cn("absolute z-10 flex flex-col overflow-hidden rounded-xl border border-white/15 bg-[#1a1140]/90 shadow-md", docked && layout.dock === "bottom" && "invisible")} style={{ bottom: 12, right: (size?.width ?? 0) - layout.map.x - layout.map.w + 12 }}>
            <button type="button" aria-label={x.zoomIn} className={cn(chrome, "border-b border-white/15")} onClick={() => stage.current?.zoomBy(1.8)}><Plus className="h-5 w-5" aria-hidden /></button>
            <button type="button" aria-label={x.zoomOut} className={chrome} onClick={() => stage.current?.zoomBy(1 / 1.8)}><Minus className="h-5 w-5" aria-hidden /></button>
          </div>

          {docked && (
            <div
              ref={dock}
              className={cn("absolute z-20", layout.dock === "bottom" && "inset-x-0 bottom-0 mx-auto max-w-xl", layout.dock === "corner" && "bottom-4 left-4", layout.dock === "column" && "right-[max(0.5rem,env(safe-area-inset-right))]", layout.dock === "column" && (layout.low ? "bottom-2" : "bottom-6"))}
              style={layout.dock === "corner" ? { width: CORNER_DOCK } : layout.dock === "column" ? { width: (size?.width ?? 0) - layout.map.w - 20 } : undefined}
            >
              <AnswerDock
                className="mx-0 sm:mb-0 lg:mb-0" good={good} title={home ? (good ? x.home : x.homeLate) : x.dark} answer={answer} flag={many ? undefined : getCountryByCca3(ghost.today[0])?.flag}
                points={gained} streak={log.streak} last={log.complete} onNext={next}
              >
                <p className="text-pretty">{words.story}</p>
              </AnswerDock>
            </div>
          )}
        </>
      )}
    </div>
  );
}

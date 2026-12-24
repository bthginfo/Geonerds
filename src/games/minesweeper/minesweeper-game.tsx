"use client";

import { useMemo, useRef, useState } from "react";
import { Eye, Flag } from "lucide-react";
import type { PlayHandlers, PlayResult } from "@/components/game/game-shell";
import { AnswerDock } from "@/components/game/answer-dock";
import { GameTopBar, LivesPill, ProgressBar, ScorePill } from "@/components/game/hud";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import { useT } from "@/i18n/I18nProvider";
import { haptic } from "@/lib/haptics";
import { createSeededRandom, newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { boardNeighbors, generateMinesweeperBoard } from "./generator";
import { MineMap, type NodeState } from "./mine-map";
import { propertyValue, sharedText, taskText } from "./property";

type Tool = "reveal" | "mark";
type Phase = "playing" | "solved" | "failed";
type Message = { text: string; tone: "plain" | "good" | "bad" };

const STARTING_LIVES = { easy: 3, medium: 2, hard: 1 } as const;
const SOLVED_BONUS = { easy: 120, medium: 280, hard: 500 } as const;
const CLUE = { easy: "exact", medium: "family", hard: "none" } as const;

export function MinesweeperGame({ difficulty, practice, seed, challenge, onFinish, onExit }: PlayHandlers) {
  const { t, locale } = useT();
  const de = locale === "de";
  const name = (code: string) => countryName(getCountryByCca3(code)!, locale);
  // "Practise mistakes" deals the same seed again and with it the same board.
  const [boardSeed] = useState(() => Math.floor(createSeededRandom(`${seed ?? newRunSeed()}:minesweeper`)() * 0xffffffff) >>> 0);
  const board = useMemo(() => generateMinesweeperBoard(boardSeed, difficulty), [boardSeed, difficulty]);
  const mines = useMemo(() => new Set(board.mines), [board]);

  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set(board.initialRevealed));
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [struck, setStruck] = useState<ReadonlySet<string>>(new Set());
  const [tool, setTool] = useState<Tool>("reveal");
  const [picked, setPicked] = useState<string | null>(null);
  const [lives, setLives] = useState<number>(STARTING_LIVES[difficulty]);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [phase, setPhase] = useState<Phase>("playing");
  const [message, setMessage] = useState<Message>({ text: de ? "Jede Zahl sagt, wie viele Nachbarn gesucht sind." : "Each number tells how many neighbours are wanted.", tone: "plain" });
  const [showDock, setShowDock] = useState(false);
  const run = useRef({ started: Date.now(), streak: 0, best: 0, errors: 0, over: false, locked: false, opened: new Set<string>(), struck: new Set<string>() });
  const pending = useRef<PlayResult | null>(null);
  const { schedule } = useGameTimeouts();

  const over = phase !== "playing";
  const values = useMemo(() => (over ? new Map(board.codes.map((code) => [code, propertyValue(getCountryByCca3(code)!, board.property, locale)])) : null), [over, board, locale]);
  const stateOf = (code: string): NodeState => (struck.has(code) ? "hit" : over && mines.has(code) ? "mine" : marked.has(code) ? "marked" : revealed.has(code) || over ? "safe" : "covered");

  function label(code: string): string {
    const state = stateOf(code), own = name(code);
    if (state === "safe") return de ? `${own}: ${board.clues[code]} gesuchte Nachbarn` : `${own}: ${board.clues[code]} wanted neighbours`;
    if (state === "covered") return de ? `${own}: verdeckt` : `${own}: covered`;
    if (state === "marked") return de ? `${own}: markiert` : `${own}: marked`;
    return de ? `${own}: gesucht` : `${own}: wanted`;
  }

  function finish(solved: boolean, points: number) {
    const { current: state } = run;
    if (state.over) return;
    state.over = true;
    setPhase(solved ? "solved" : "failed");
    setPicked(null);
    if (solved) { setMessage({ text: de ? "Alle gefunden." : "All found.", tone: "good" }); sound.finish(); haptic.success(); } else { sound.wrong(); haptic.error(); setScore(0); }
    pending.current = {
      score: practice ? 0 : points,
      correct: solved ? board.mineCount : 0,
      total: board.mineCount,
      bestStreak: state.best,
      durationMs: Math.max(500, Date.now() - state.started),
      mode: solved && state.errors === 0 ? "logic;flawless" : "logic",
      countryHits: solved ? board.mines : [],
      wrap: { title: solved ? (de ? "Rätsel gelöst!" : "Puzzle solved!") : de ? "Diesmal nicht" : "Not this time", detail: sharedText(board.property, locale) },
      review: board.mines.map((code) => ({
        key: `${boardSeed}:${code}`, good: solved && !state.struck.has(code), answer: name(code), flag: getCountryByCca3(code)!.flag,
        subject: propertyValue(getCountryByCca3(code)!, board.property, locale),
        ...(state.struck.has(code) ? { picked: de ? "aufgedeckt statt markiert" : "revealed instead of marked" } : solved ? {} : { picked: marked.has(code) ? (de ? "markiert" : "marked") : de ? "nicht markiert" : "not marked" }),
      })),
    };
    schedule(() => setShowDock(true), solved ? 700 : 900);
  }

  /** The solved board stays until the player goes on; leaving hands the run over as well. */
  function report() {
    const result = pending.current;
    if (!result) return;
    pending.current = null;
    onFinish(result);
  }
  useCommitOnLeave(report, { hiddenMs: 20_000 });

  function loseLife(text: string) {
    const { current: state } = run;
    state.errors += 1; state.streak = 0;
    setMessage({ text, tone: "bad" });
    sound.wrong(); haptic.error();
    if (practice) return;
    const left = Math.max(0, lives - 1);
    setLives(left);
    setScore((old) => Math.max(0, old - 60));
    if (left === 0) finish(false, 0);
  }

  function explain(code: string) {
    const around = boardNeighbors(board, code), done = around.filter((other) => marked.has(other) || struck.has(other)).length, number = board.clues[code];
    const text = de
      ? number ? `${name(code)}: ${number} von ${around.length} Nachbarn ${number === 1 ? "ist" : "sind"} gesucht${done ? `, ${done} ${done === 1 ? "ist" : "sind"} markiert` : ""}.` : `${name(code)}: Kein Nachbar ist gesucht.`
      : number ? `${name(code)}: ${number} of ${around.length} neighbours ${number === 1 ? "is" : "are"} wanted${done ? `, ${done} marked` : ""}.` : `${name(code)}: no neighbour is wanted.`;
    setMessage({ text, tone: "plain" });
  }

  function mark(code: string) {
    if (run.current.over || struck.has(code)) return;
    if (revealed.has(code)) { setPicked(code); explain(code); return; }
    setMoves((old) => old + 1); setPicked(null);
    if (marked.has(code)) {
      setMarked((old) => { const next = new Set(old); next.delete(code); return next; });
      setMessage({ text: de ? `${name(code)}: Markierung entfernt.` : `${name(code)}: mark removed.`, tone: "plain" });
      haptic.tap();
      return;
    }
    if (marked.size >= board.mineCount) {
      setMessage({ text: de ? `Mehr als ${board.mineCount} sind es nicht. Nimm erst eine Markierung weg.` : `There are only ${board.mineCount}. Remove a mark first.`, tone: "plain" });
      return;
    }
    setMarked((old) => new Set(old).add(code));
    setMessage({ text: de ? `${name(code)}: als gesucht markiert.` : `${name(code)}: marked as wanted.`, tone: "plain" });
    sound.tick(); haptic.tap();
  }

  function activate(code: string) {
    const { current: state } = run;
    if (state.over || state.locked) return;
    if (revealed.has(code)) { setPicked(code); explain(code); return; }
    if (tool === "mark") { mark(code); return; }
    if (struck.has(code)) return;
    setPicked(null);
    if (marked.has(code)) { setMessage({ text: de ? `${name(code)} ist markiert. Nimm die Markierung weg, um aufzudecken.` : `${name(code)} is marked. Remove the mark to reveal it.`, tone: "plain" }); return; }
    if (state.opened.has(code)) return;
    state.opened.add(code);
    setMoves((old) => old + 1);
    if (mines.has(code)) {
      state.struck.add(code);
      setStruck(new Set(state.struck));
      setMarked((old) => { const next = new Set(old); if (next.size >= board.mineCount) { const loose = [...next].find((other) => !mines.has(other)); if (loose) next.delete(loose); } return next.add(code); });
      loseLife(de ? `${name(code)} gehört zu den Gesuchten!${practice ? "" : " Ein Leben weg."}` : `${name(code)} is one of the wanted!${practice ? "" : " One life lost."}`);
      return;
    }
    state.streak += 1; state.best = Math.max(state.best, state.streak);
    setRevealed((old) => new Set(old).add(code));
    if (!practice) { const points = 35 + state.streak * 5; setScore((old) => old + points); }
    const number = board.clues[code];
    setMessage({ text: de ? `${name(code)} ist sicher. ${number ? `${number} ${number === 1 ? "Nachbar ist" : "Nachbarn sind"} gesucht.` : "Kein Nachbar ist gesucht."}` : `${name(code)} is safe. ${number ? `${number} ${number === 1 ? "neighbour is" : "neighbours are"} wanted.` : "No neighbour is wanted."}`, tone: "good" });
    sound.correct(); haptic.success();
  }

  function check() {
    const { current: state } = run;
    if (state.over || state.locked || marked.size !== board.mineCount) return;
    const right = [...marked].filter((code) => mines.has(code)).length;
    if (right < board.mineCount) {
      state.locked = true;
      schedule(() => { state.locked = false; }, 300);
      loseLife(de ? `${right ? `Nur ${right} von ${board.mineCount} Markierungen stimmen.` : "Keine Markierung stimmt."}${practice ? "" : " Ein Leben weg."}` : `${right ? `Only ${right} of ${board.mineCount} marks are right.` : "No mark is right."}${practice ? "" : " One life lost."}`);
      return;
    }
    const extra = practice ? 0 : board.mineCount * 180 + lives * 120 + SOLVED_BONUS[difficulty];
    state.best = Math.max(state.best, board.mineCount);
    setBonus(extra); setScore(score + extra);
    finish(true, score + extra);
  }

  const left = board.mineCount - marked.size;
  const settled = [...revealed].length + marked.size;
  return (
    <div className="flex flex-1 flex-col">
      <GameTopBar title={t("games.minesweeper.name")} onExit={() => { if (pending.current) report(); else onExit(); }} leave={over ? undefined : { done: moves, total: board.codes.length, practice, challenge }}>
        {!practice && <LivesPill lives={lives} max={STARTING_LIVES[difficulty]} />}
        {!practice && <ScorePill value={score} />}
      </GameTopBar>
      <ProgressBar value={over ? 1 : settled / board.codes.length} />
      <div className="map-stage">
        <div className="area-head">
          <h2 className="text-balance font-display text-[22px] font-bold leading-[1.05] lg:text-[28px]">{taskText(board.property, board.mineCount, over ? "exact" : CLUE[difficulty], locale)}</h2>
          <p role="status" aria-live="polite" className={cn("mt-1 line-clamp-2 min-h-9 text-sm leading-tight lg:min-h-10 lg:text-[15px]", message.tone === "bad" ? "font-semibold text-danger" : message.tone === "good" ? "font-semibold text-success" : "text-muted-foreground")}>{message.text}</p>
        </div>
        <div className="area-map map-sea">
          <MineMap board={board} stateOf={stateOf} over={over} values={values} label={label} picked={picked} onPick={setPicked} onReveal={activate} onMark={mark} />
        </div>
        <div className="area-panel relative">
          <div className={cn("grid gap-2.5", showDock && "lg:hidden")}>
            <div role="group" aria-label={de ? "Was ein Tipp tut" : "What a tap does"} className="grid grid-cols-2 rounded-2xl bg-muted p-1">
              {([["reveal", Eye, t("mines.reveal")], ["mark", Flag, t("mines.mark")]] as const).map(([id, Icon, text]) => (
                <button key={id} type="button" aria-pressed={tool === id} disabled={over} onClick={() => setTool(id)} className={cn("flex min-h-12 items-center justify-center gap-2 rounded-xl text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", tool === id ? (id === "mark" ? "bg-amber-400 text-amber-950 shadow-sm" : "bg-card text-foreground shadow-sm") : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="h-5 w-5" aria-hidden />{text}
                </button>
              ))}
            </div>
            <Button size="lg" className="w-full" disabled={over || left !== 0} onClick={check}>
              {left > 0 ? (de ? `Noch ${left} ${left === 1 ? "Markierung" : "Markierungen"}` : `${left} ${left === 1 ? "mark" : "marks"} to go`) : t("mines.checkMarks")}
            </Button>
            <ul className="mt-3 hidden gap-2 text-[15px] leading-snug text-muted-foreground lg:grid">
              <li>{de ? "Linien verbinden Nachbarländer. Zeig auf eine Zahl, dann leuchten sie auf." : "Lines connect neighbouring countries. Point at a number to light them up."}</li>
              <li>{de ? "Rechtsklick oder M markiert, ohne umzuschalten." : "Right click or M marks without switching."}</li>
              <li>{de ? "Mit den Pfeiltasten wanderst du von Land zu Land." : "Arrow keys take you from country to country."}</li>
            </ul>
          </div>
          {showDock && (
            <div className="absolute inset-x-0 bottom-0 px-4 lg:static lg:px-0">
              <AnswerDock good={phase === "solved"} title={phase === "solved" ? (de ? "Gelöst!" : "Solved!") : de ? "Keine Leben mehr" : "No lives left"} points={bonus || undefined} last onNext={report}>
                <p className="text-[15px] font-semibold text-foreground">{sharedText(board.property, locale)}</p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {board.mines.map((code) => (
                    <li key={code} className="flex items-center gap-1.5"><FlagImage code={getCountryByCca3(code)!.flag} className="w-6 rounded-[3px]" /><span><span className="font-semibold text-foreground">{name(code)}</span> {values?.get(code)}</span></li>
                  ))}
                </ul>
              </AnswerDock>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

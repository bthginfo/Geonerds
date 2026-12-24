"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Ban, Check, RotateCw, Rows3, Waves, X } from "lucide-react";
import { AnswerDock } from "@/components/game/answer-dock";
import { tileClass } from "@/components/game/answers";
import { useGameInfo } from "@/components/game/game-help";
import type { PlayHandlers } from "@/components/game/game-shell";
import { GameTopBar, ScorePill } from "@/components/game/hud";
import { countryName, getCountryByCca3 } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { newRunSeed } from "@/lib/random";
import { sound } from "@/lib/sound";
import { haptic } from "@/lib/haptics";
import { cn, formatNumber } from "@/lib/utils";
import type { Country } from "@/lib/types";
import { useCommitOnLeave } from "@/games/use-commit-on-leave";
import { useGameTimeouts } from "@/games/use-game-timeouts";
import {
  BOARD_SIZE, TIDE_EVERY, TIDE_SHAPE, canPlace, createRun, fitsAnywhere, nameTrayPiece, pieceFits, placeTrayPiece, previewClear,
  rotateTrayPiece, spendTide, suggestAnchor, suggestTide, summarize, tideCells, trayChoices, trayShape, type PieceShape,
} from "./engine";
import { SeaBoard, TideGhost, type Anchor, type Wash } from "./board";
import { CountryOutline, PieceBlocks } from "./piece-art";

const DRAG_THRESHOLD = 6;

type AimMode = "pointer" | "touch" | "keys";
/** The piece in hand, or the tide. */
type Hand = number | "tide" | null;
interface DragInfo {
  slot: number;
  pointerId: number;
  touch: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
  started: boolean;
  grabX: number;
  grabY: number;
  pieceW: number;
  pieceH: number;
  cell: number;
  grid: DOMRect;
}

const country = (cca3: string) => getCountryByCca3(cca3) as Country;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function centredAnchor(shape: PieceShape, row: number, col: number): Anchor {
  return {
    row: clamp(row - Math.floor(shape.h / 2), 0, BOARD_SIZE - shape.h),
    col: clamp(col - Math.floor(shape.w / 2), 0, BOARD_SIZE - shape.w),
  };
}

/** Rows (or columns) of which every square was cleared. */
function fullLines(cells: ReadonlySet<number>, column: boolean): number[] {
  return Array.from({ length: BOARD_SIZE }, (_, i) => i).filter((i) =>
    Array.from({ length: BOARD_SIZE }, (_, j) => (column ? j * BOARD_SIZE + i : i * BOARD_SIZE + j)).every((index) => cells.has(index)));
}

export function AtlasBlastGame(handlers: PlayHandlers) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const { schedule } = useGameTimeouts();
  const { difficulty, practice } = handlers;
  const [seed] = useState(() => handlers.seed ?? newRunSeed());
  // Practising mistakes: the countries that were named wrong come first.
  const only = useGameInfo()?.only;
  const [game, setGame] = useState(() => createRun(seed, difficulty, practice, only));
  const [hand, setHand] = useState<Hand>(0);
  const [aim, setAim] = useState<AimMode>("pointer");
  const [ghost, setGhost] = useState<Anchor | null>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [dragCell, setDragCell] = useState(40);
  /** The last answer, by position in the piece sequence. */
  const [answered, setAnswered] = useState<{ index: number; pick: string } | null>(null);
  const [message, setMessage] = useState(() => t("atlasblast.status.start"));
  const [washing, setWashing] = useState<Wash | null>(null);
  const [floater, setFloater] = useState<{ key: number; points: string; name: string; note: string } | null>(null);
  const [showOver, setShowOver] = useState(false);
  const startedAt = useRef(0);
  const finished = useRef(false);
  const dragRef = useRef<DragInfo | null>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const trayRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const ghostRef = useRef<Anchor | null>(null);

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const name = useCallback((cca3: string) => countryName(country(cca3), locale), [locale]);
  const selected = typeof hand === "number" ? hand : null;
  const flooding = hand === "tide";
  const selectedPiece = selected !== null ? game.tray[selected] : null;
  const selectedShape = flooding ? TIDE_SHAPE : selectedPiece ? trayShape(selectedPiece) : null;
  const activePiece = dragSlot !== null ? game.tray[dragSlot] : selectedPiece;
  const activeShape = dragSlot !== null ? (activePiece ? trayShape(activePiece) : null) : selectedShape;
  const tideNow = flooding && dragSlot === null;
  const ghostValid = Boolean(ghost && activeShape && (tideNow || canPlace(game.board, activeShape, ghost.row, ghost.col)));
  const clearing = useMemo(
    () => new Set(!ghost || !activeShape || !ghostValid ? [] : tideNow ? tideCells(game.board, ghost.row, ghost.col) : previewClear(game.board, activeShape, ghost.row, ghost.col)),
    [ghost, activeShape, ghostValid, tideNow, game.board],
  );
  const fits = useMemo(
    () => game.tray.map((piece) => (piece ? { any: pieceFits(game.board, piece.cca3), now: fitsAnywhere(game.board, trayShape(piece)) } : { any: false, now: false })),
    [game],
  );
  const stuck = !game.over && !fits.some((fit) => fit.any);
  const filled = game.board.filter((cell) => cell !== 0).length;

  const updateGhost = useCallback((next: Anchor | null) => {
    const current = ghostRef.current;
    if (current?.row === next?.row && current?.col === next?.col) return;
    ghostRef.current = next;
    setGhost(next);
  }, []);

  const describeGhost = useCallback((shape: PieceShape, anchor: Anchor, board: readonly number[]) => {
    const where = t("atlasblast.status.position", { row: anchor.row + 1, col: anchor.col + 1 });
    if (shape === TIDE_SHAPE) return `${where} ${t("atlasblast.tide.frees", { n: tideCells(board, anchor.row, anchor.col).length })}`;
    if (!canPlace(board, shape, anchor.row, anchor.col)) return `${where} ${t("atlasblast.status.blocked")}`;
    const cleared = new Set(previewClear(board, shape, anchor.row, anchor.col));
    const lines = fullLines(cleared, false).length + fullLines(cleared, true).length;
    if (!lines) return `${where} ${t("atlasblast.status.fits")}`;
    return `${where} ${lines === 1 ? t("atlasblast.status.clears1") : t("atlasblast.status.clearsN", { n: lines })}`;
  }, [t]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const summary = summarize(game);
    handlers.onFinish({
      ...summary,
      durationMs: Math.max(500, Date.now() - startedAt.current),
      review: game.named.map(({ cca3, pick }) => ({
        key: cca3, good: pick === cca3, answer: name(cca3), flag: country(cca3).flag,
        ...(pick === cca3 ? {} : { picked: name(pick) }),
      })),
      wrap: { detail: t("atlasblast.over.line", { lines: formatNumber(game.lines, locale), placed: formatNumber(game.placed, locale) }) },
    });
  }, [game, handlers, locale, name, t]);

  // An endless run is over when the player leaves it; the score so far counts.
  useCommitOnLeave(finish, { active: game.placed > 0 && !practice });

  function select(slot: number, mode: AimMode) {
    const piece = game.tray[slot];
    if (!piece || game.over) return;
    if (hand === slot && mode !== "keys") { rotate(slot); return; }
    const shape = trayShape(piece);
    setHand(slot);
    setAim(mode);
    const label = piece.naming === "unknown" ? t("atlasblast.pieceShort", { n: slot + 1 }) : name(piece.cca3);
    if (mode === "keys") {
      const anchor = suggestAnchor(game.board, shape) ?? centredAnchor(shape, 4, 4);
      updateGhost(anchor);
      setMessage(`${t("atlasblast.status.selectedKeys", { name: label })} ${describeGhost(shape, anchor, game.board)}`);
      boardRef.current?.focus();
    } else {
      updateGhost(null);
      setMessage(t(mode === "touch" ? "atlasblast.status.selected" : "atlasblast.status.selectedPointer", { name: label }));
    }
  }

  function toggleTide(mode: AimMode) {
    if (game.over || (!flooding && game.tides < 1)) return;
    if (flooding) {
      updateGhost(null);
      setHand(game.tray.findIndex(Boolean));
      return;
    }
    haptic.tap();
    setFloater(null);
    const anchor = suggestTide(game.board);
    setHand("tide");
    setAim(mode);
    updateGhost(mode === "pointer" ? null : anchor);
    setMessage(`${t("atlasblast.tide.aim")} ${t("atlasblast.tide.hint")}`);
    boardRef.current?.focus({ preventScroll: true });
  }

  function flood(anchor: Anchor) {
    const result = spendTide(game, anchor.row, anchor.col);
    if (!result) { haptic.error(); setMessage(t("atlasblast.tide.none")); return; }
    sound.correct();
    haptic.success();
    const key = -(game.placed * 10 + result.state.tides + 1);
    if (!reducedMotion) {
      setWashing({ key, cells: result.cleared, rows: [], cols: [], tide: anchor });
      schedule(() => setWashing((current) => (current?.key === key ? null : current)), 900);
    }
    setGame(result.state);
    updateGhost(null);
    setHand(result.state.tray.findIndex(Boolean));
    setMessage(t("atlasblast.tide.done", { n: result.cleared.length }));
    if (result.state.over) schedule(() => setShowOver(true), reducedMotion ? 150 : 1000);
  }

  function place(slot: number, anchor: Anchor) {
    const piece = game.tray[slot];
    if (!piece) return false;
    const next = placeTrayPiece(game, slot, anchor.row, anchor.col);
    if (!next) {
      haptic.error();
      setMessage(`${t("atlasblast.status.position", { row: anchor.row + 1, col: anchor.col + 1 })} ${t("atlasblast.status.blocked")}`);
      return false;
    }
    const last = next.last!;
    const placedName = name(piece.cca3);
    const points = formatNumber(last.points.total, locale);
    const parts = [
      piece.naming === "unknown"
        ? practice ? t("atlasblast.status.placedUnknownPractice", { name: placedName }) : t("atlasblast.status.placedUnknown", { name: placedName, points })
        : practice ? t("atlasblast.status.placedPractice", { name: placedName }) : t("atlasblast.status.placed", { name: placedName, points }),
    ];
    let note = "";
    if (last.linesCleared) {
      note = last.linesCleared === 1 ? t("atlasblast.status.lines1") : t("atlasblast.status.linesN", { n: last.linesCleared });
      if (last.combo >= 2) note += `, ${t("atlasblast.status.combo", { n: last.combo })}`;
      parts.push(note);
      sound.correct();
      haptic.success();
      if (!reducedMotion) {
        const cells = new Set(last.cleared.map(({ index }) => index));
        setWashing({ key: last.placementId, cells: last.cleared, rows: fullLines(cells, false), cols: fullLines(cells, true), tide: null });
        schedule(() => setWashing((current) => (current?.key === last.placementId ? null : current)), 900);
      }
    } else {
      sound.tick();
      haptic.tap();
    }
    setFloater({ key: last.placementId, points: practice ? "" : `+${points}`, name: placedName, note });
    schedule(() => setFloater((current) => (current?.key === last.placementId ? null : current)), note ? 1900 : 1500);
    setGame(next);
    setHand(next.tray.findIndex(Boolean));
    setAim((mode) => (mode === "keys" ? mode : "pointer"));
    updateGhost(null);
    setMessage(parts.join(" "));
    if (next.over) schedule(() => setShowOver(true), reducedMotion ? 150 : 1000);
    return true;
  }

  function rotate(slot: number) {
    const piece = game.tray[slot];
    if (!piece || game.over || dragSlot !== null) return;
    const next = rotateTrayPiece(game, slot);
    const shape = trayShape(next.tray[slot]!);
    setGame(next);
    haptic.tap();
    let text = t("atlasblast.status.rotated", { name: piece.naming === "unknown" ? t("atlasblast.pieceShort", { n: slot + 1 }) : name(piece.cca3) });
    if (hand !== slot) { setHand(slot); updateGhost(null); }
    else if (ghostRef.current) {
      let anchor: Anchor = { row: clamp(ghostRef.current.row, 0, BOARD_SIZE - shape.h), col: clamp(ghostRef.current.col, 0, BOARD_SIZE - shape.w) };
      // Keyboard aiming jumps to the nearest free spot when the turned piece no longer fits here.
      if (aim === "keys" && !canPlace(next.board, shape, anchor.row, anchor.col)) anchor = suggestAnchor(next.board, shape) ?? anchor;
      updateGhost(anchor);
      text += ` ${describeGhost(shape, anchor, next.board)}`;
    }
    setMessage(text);
  }

  function answer(pick: string) {
    if (selected === null || !selectedPiece || selectedPiece.naming !== "unknown" || game.over) return;
    const next = nameTrayPiece(game, selected, pick);
    const correct = pick === selectedPiece.cca3;
    if (correct) { sound.correct(); haptic.success(); } else { sound.wrong(); haptic.error(); }
    setGame(next);
    setAnswered({ index: selectedPiece.index, pick });
    setMessage([
      correct
        ? practice ? t("atlasblast.status.namedRightPractice", { name: name(selectedPiece.cca3) }) : t("atlasblast.status.namedRight", { name: name(selectedPiece.cca3) })
        : t("atlasblast.status.namedWrong", { name: name(selectedPiece.cca3) }),
      next.tides > game.tides ? t("atlasblast.tide.won") : "",
    ].filter(Boolean).join(" "));
    if (next.over) schedule(() => setShowOver(true), 1600);
  }

  /** Uses what is in hand: the piece or the tide. */
  function settle(anchor: Anchor) {
    if (flooding) flood(anchor);
    else if (selected !== null) place(selected, anchor);
  }

  const choices = selectedPiece && selected !== null ? trayChoices(game, selected) : [];
  /** Names in two rows. Their room stays when nothing or the tide is in hand, so that the board keeps its size. */
  const twoRows = difficulty === "hard";

  // --- Pointer: drag from the tray, or tap to select -----------------------

  function onTrayPointerDown(event: ReactPointerEvent<HTMLButtonElement>, slot: number) {
    const piece = game.tray[slot];
    if (!piece || game.over || event.button !== 0 || !gridRef.current) return;
    const shape = trayShape(piece);
    const grid = gridRef.current.getBoundingClientRect();
    const cell = grid.width / BOARD_SIZE;
    const pieceW = shape.w * cell;
    const pieceH = shape.h * cell;
    const touch = event.pointerType !== "mouse";
    let grabX = pieceW / 2;
    let grabY = pieceH + Math.max(26, cell * 0.9);
    if (!touch) {
      const art = event.currentTarget.querySelector("[data-blocks]")?.getBoundingClientRect();
      const fx = art && art.width ? clamp((event.clientX - art.left) / art.width, 0, 1) : 0.5;
      const fy = art && art.height ? clamp((event.clientY - art.top) / art.height, 0, 1) : 0.5;
      grabX = fx * pieceW;
      grabY = fy * pieceH;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      slot, pointerId: event.pointerId, touch, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      started: false, grabX, grabY, pieceW, pieceH, cell, grid,
    };
  }

  function positionFloat(drag: DragInfo) {
    if (floatRef.current) floatRef.current.style.transform = `translate3d(${drag.x - drag.grabX}px, ${drag.y - drag.grabY}px, 0)`;
  }

  useLayoutEffect(() => {
    if (dragSlot !== null && dragRef.current) positionFloat(dragRef.current);
  }, [dragSlot]);

  function onTrayPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.started) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < DRAG_THRESHOLD) return;
      drag.started = true;
      setHand(drag.slot);
      setDragCell(drag.cell);
      setDragSlot(drag.slot);
    }
    positionFloat(drag);
    const shape = trayShape(game.tray[drag.slot]!);
    const left = drag.x - drag.grabX;
    const top = drag.y - drag.grabY;
    const cx = left + drag.pieceW / 2;
    const cy = top + drag.pieceH / 2;
    const { grid, cell: pitch } = drag;
    if (cx < grid.left - pitch / 2 || cx > grid.right + pitch / 2 || cy < grid.top - pitch / 2 || cy > grid.bottom + pitch / 2) {
      updateGhost(null);
      return;
    }
    updateGhost({
      row: clamp(Math.round((top - grid.top) / pitch), 0, BOARD_SIZE - shape.h),
      col: clamp(Math.round((left - grid.left) / pitch), 0, BOARD_SIZE - shape.w),
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.started) {
      if (!cancelled) select(drag.slot, drag.touch ? "touch" : "pointer");
      return;
    }
    const anchor = ghostRef.current;
    setDragSlot(null);
    if (!cancelled && anchor && place(drag.slot, anchor)) return;
    updateGhost(null);
    if (!cancelled && anchor) haptic.error();
  }

  // --- Pointer on the board (after selecting a piece) ----------------------

  function cellAt(event: ReactPointerEvent<HTMLDivElement>): Anchor | null {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((event.clientX - rect.left) / rect.width) * BOARD_SIZE);
    const row = Math.floor(((event.clientY - rect.top) / rect.height) * BOARD_SIZE);
    if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) return null;
    return { row, col };
  }

  function onBoardPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || !selectedShape || dragSlot !== null || game.over) return;
    const cell = cellAt(event);
    updateGhost(cell ? centredAnchor(selectedShape, cell.row, cell.col) : null);
    if (aim !== "pointer") setAim("pointer");
  }

  function onBoardPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!selectedShape || dragSlot !== null || game.over || (event.target as HTMLElement).closest("button")) return;
    const cell = cellAt(event);
    if (!cell) return;
    if (event.pointerType === "mouse") {
      settle(centredAnchor(selectedShape, cell.row, cell.col));
      return;
    }
    const current = ghostRef.current;
    const insideGhost = current && cell.row >= current.row && cell.row < current.row + selectedShape.h && cell.col >= current.col && cell.col < current.col + selectedShape.w;
    if (current && insideGhost && ghostValid) {
      settle(current);
      return;
    }
    const anchor = centredAnchor(selectedShape, cell.row, cell.col);
    setAim("touch");
    updateGhost(anchor);
    setMessage(describeGhost(selectedShape, anchor, game.board));
  }

  // --- Keyboard ------------------------------------------------------------

  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  const onKey = (event: KeyboardEvent) => {
    if (game.over || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [role='dialog']") || document.querySelector("[role='dialog']")) return;
    const onBoard = target === boardRef.current || target === document.body;
    if (/^[1-3]$/.test(event.key)) {
      const slot = Number(event.key) - 1;
      if (game.tray[slot]) { event.preventDefault(); select(slot, "keys"); }
      return;
    }
    if (/^[ft]$/i.test(event.key)) { event.preventDefault(); toggleTide("keys"); return; }
    if (!selectedShape) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (flooding) toggleTide("keys");
      else updateGhost(null);
      return;
    }
    if (/^r$/i.test(event.key) && selected !== null) { event.preventDefault(); rotate(selected); return; }
    const letter = "abcd".indexOf(event.key.toLowerCase());
    if (letter >= 0 && choices[letter]) { event.preventDefault(); answer(choices[letter]); return; }
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[event.key] && (onBoard || aim === "keys")) {
      event.preventDefault();
      const base = ghostRef.current ?? (flooding ? suggestTide(game.board) : suggestAnchor(game.board, selectedShape)) ?? centredAnchor(selectedShape, 4, 4);
      const [dr, dc] = moves[event.key];
      const anchor = {
        row: clamp(base.row + (ghostRef.current ? dr : 0), 0, BOARD_SIZE - selectedShape.h),
        col: clamp(base.col + (ghostRef.current ? dc : 0), 0, BOARD_SIZE - selectedShape.w),
      };
      setAim("keys");
      updateGhost(anchor);
      setMessage(describeGhost(selectedShape, anchor, game.board));
      if (!onBoard) boardRef.current?.focus();
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && onBoard) {
      event.preventDefault();
      const anchor = ghostRef.current ?? (flooding ? null : suggestAnchor(game.board, selectedShape));
      if (anchor) settle(anchor);
    }
  };

  useEffect(() => {
    keyHandler.current = onKey;
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  function onTrayKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, slot: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      select(slot, "keys");
    }
  }

  // --- Render --------------------------------------------------------------

  const flagOf = (piece: { cca3: string; naming: string }) => (piece.naming === "correct" ? country(piece.cca3).flag : null);
  const label = t(practice ? "atlasblast.naming.title" : "atlasblast.naming.titleBonus");
  const streakLeft = TIDE_EVERY - (game.namingStreak % TIDE_EVERY);

  return (
    <div className="play-ground flex flex-1 flex-col">
      <GameTopBar title={t("games.atlas-blast.name")} onExit={game.over ? finish : handlers.onExit} leave={game.over ? undefined : { done: game.placed, total: 0, practice, challenge: handlers.challenge, onFinish: finish }}>
        {!practice && <ScorePill value={game.score} />}
        <span aria-label={t("atlasblast.lines", { n: game.lines })} className="flex min-h-7 items-center gap-1 rounded-full bg-muted px-2.5 text-[13px] font-bold tabular-nums sm:min-h-8 sm:text-sm">
          <Rows3 className="h-3.5 w-3.5" aria-hidden />
          {formatNumber(game.lines, locale)}
        </span>
      </GameTopBar>

      <p aria-live="polite" className="sr-only">{message}</p>

      <div className={cn(
        "mx-auto grid w-full max-w-[34rem] flex-1 content-start gap-2 px-3 pb-3 pt-2 sm:gap-3 sm:px-4 lg:max-w-[70rem] lg:grid-cols-[minmax(0,1fr)_25rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10 lg:pt-6",
        twoRows ? "[--room:23.9rem]" : "[--room:20.5rem]",
      )}>
        {/* The question about the piece in hand */}
        <section className="lg:col-start-2" aria-label={t("atlasblast.naming.title")}>
          <div className="flex min-h-11 items-center justify-between gap-2">
            <p className={cn("min-w-0 text-balance font-display text-lg font-bold leading-[1.1] sm:text-xl", !flooding && selectedPiece && (selectedPiece.naming === "correct" ? "text-success" : selectedPiece.naming === "wrong" && "text-danger"))}>
              {flooding ? t("atlasblast.tide.aim")
                : stuck && game.tides ? t("atlasblast.stuck.tide")
                : stuck && selectedPiece?.naming !== "wrong" ? t(streakLeft === 1 ? "atlasblast.stuck.name" : "atlasblast.stuck.names", { n: streakLeft })
                : !selectedPiece || selectedPiece.naming === "unknown" ? label
                : selectedPiece.naming === "correct" ? t(practice ? "atlasblast.naming.right" : "atlasblast.naming.rightBonus") : t("atlasblast.naming.answer", { name: name(selectedPiece.cca3) })}
            </p>
            <button
              type="button"
              disabled={game.over || (!game.tides && !flooding)}
              aria-pressed={flooding}
              aria-label={game.tides ? t("atlasblast.tide.have", { n: game.tides }) : t("atlasblast.tide.progress", { n: streakLeft })}
              title={t("atlasblast.tide.progress", { n: streakLeft })}
              onClick={(event) => toggleTide(event.detail === 0 ? "keys" : matchMedia("(hover: hover)").matches ? "pointer" : "touch")}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                game.tides ? "bg-sky-700 text-white shadow-[0_4px_14px_-4px_oklch(0.5_0.13_235/.7)] hover:bg-sky-800" : "bg-muted text-muted-foreground",
                stuck && game.tides > 0 && !flooding && "animate-pulse motion-reduce:animate-none",
              )}
            >
              {flooding ? <X className="h-4 w-4" aria-hidden /> : <Waves className="h-4 w-4" aria-hidden />}
              {flooding ? t("atlasblast.tide.cancel") : <>{t("atlasblast.tide")}{game.tides > 1 && ` ×${game.tides}`}</>}
              {!flooding && !game.tides && <span aria-hidden className="flex gap-1">{Array.from({ length: TIDE_EVERY }, (_, i) => <span key={i} className={cn("h-2 w-2 rounded-full", i < TIDE_EVERY - streakLeft ? "bg-sky-600 dark:bg-sky-400" : "bg-current opacity-25")} />)}</span>}
            </button>
          </div>
          {flooding ? (
            <p className={cn("mt-1 grid place-items-center rounded-xl bg-card px-3 text-center text-[15px] font-medium", twoRows ? "min-h-[6.375rem]" : "min-h-12")}>{t("atlasblast.tide.hint")}</p>
          ) : (
            <div className={cn("mt-1 grid gap-1.5 lg:gap-2", twoRows ? "grid-cols-2" : "grid-cols-3 lg:grid-cols-1", !choices.length && (twoRows ? "min-h-[6.375rem]" : "min-h-12"))}>
              {choices.map((cca3, index) => {
                const piece = selectedPiece!;
                const open = piece.naming === "unknown" && !game.over;
                const right = !open && cca3 === piece.cca3;
                const wrong = !open && answered?.index === piece.index && answered.pick === cca3 && !right;
                return (
                  <button
                    key={`${piece.index}-${cca3}`} type="button" disabled={!open} onClick={() => answer(cca3)}
                    className={cn(tileClass(open ? "open" : right ? "right" : wrong ? "wrong" : "rest"), "min-h-12 justify-center gap-1 rounded-xl px-1.5 py-1 text-center font-display text-[15px] leading-[1.05] lg:min-h-12 lg:justify-start lg:gap-2.5 lg:px-3 lg:text-left lg:text-lg")}
                  >
                    <kbd aria-hidden className="hidden h-7 w-7 shrink-0 place-items-center rounded-lg bg-muted font-sans text-xs font-bold text-muted-foreground lg:pointer-fine:grid">{"ABCD"[index]}</kbd>
                    <span className="min-w-0 hyphens-auto break-words">{name(cca3)}</span>
                    {right && <Check className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden />}
                    {wrong && <X className="h-4 w-4 shrink-0" strokeWidth={3} aria-hidden />}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Board */}
        <div className="flex justify-center lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:[--room:6.6rem]">
          <div
            ref={boardRef}
            tabIndex={0}
            role="application"
            aria-label={t("atlasblast.board", { n: filled })}
            aria-describedby="atlas-blast-keys"
            onPointerMove={onBoardPointerMove}
            onPointerLeave={(event) => { if (event.pointerType === "mouse" && aim === "pointer" && dragSlot === null) updateGhost(null); }}
            onPointerUp={onBoardPointerUp}
            className="relative self-start touch-manipulation rounded-md bg-[oklch(0.97_0.012_95)] p-2 shadow-[0_10px_30px_-14px_oklch(0.25_0.06_250/.6)] outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:bg-[oklch(0.8_0.02_95)]"
            style={{ width: "max(17rem, min(100%, 44rem, calc(100dvh - var(--room))))" }}
          >
            <SeaBoard game={game} washing={washing} clearing={clearing} gridRef={gridRef}>
              {ghost && tideNow && <TideGhost anchor={ghost} />}
              {ghost && !tideNow && activePiece && activeShape && (
                <span className={cn("pointer-events-none absolute", ghostValid && "opacity-80 drop-shadow-[0_0_5px_white]")} style={{ left: `calc(${ghost.col} * var(--cell))`, top: `calc(${ghost.row} * var(--cell))` }}>
                  <PieceBlocks shape={activeShape} flag={flagOf(activePiece)} bad={!ghostValid} showOutline={false} />
                </span>
              )}
              {ghost && ghostValid && activeShape && aim === "touch" && dragSlot === null && (
                <button
                  type="button"
                  onClick={() => settle(ghost)}
                  className="absolute z-10 inline-flex h-11 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 text-[15px] font-bold text-slate-950 shadow-[0_4px_16px_oklch(0.2_0.06_250/.5)]"
                  style={{ left: `clamp(4.6rem, calc(${ghost.col + activeShape.w / 2} * var(--cell)), calc(100% - 4.6rem))`, top: ghost.row + activeShape.h <= 6 ? `calc(${ghost.row + activeShape.h} * var(--cell) + 6px)` : `calc(${ghost.row} * var(--cell) - 50px)` }}
                >
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden />{t(flooding ? "atlasblast.tide.here" : "atlasblast.here")}
                </button>
              )}
              {!game.placed && !ghost && <p className="pointer-events-none absolute inset-x-6 bottom-[9%] text-balance text-center font-display text-xl font-bold leading-tight text-white [text-shadow:0_1px_6px_oklch(0.25_0.08_250/.8)] sm:text-2xl">{t("atlasblast.status.start")}</p>}
              {floater && (
                <motion.div
                  key={floater.key}
                  aria-hidden
                  className="pointer-events-none absolute inset-x-3 top-[36%] z-10 flex flex-col items-center gap-1.5 text-center"
                  initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                >
                  <span className="flex flex-wrap items-baseline justify-center gap-x-2.5 rounded-2xl bg-slate-950/85 px-4 py-1.5 font-display text-2xl font-bold leading-tight text-white">
                    {floater.name}{floater.points && <span className="tabular-nums text-amber-300">{floater.points}</span>}
                  </span>
                  {floater.note && <span className="rounded-full bg-white px-3.5 py-1 text-[15px] font-bold text-slate-950 shadow-md">{floater.note}</span>}
                </motion.div>
              )}
            </SeaBoard>
          </div>
        </div>

        {/* Tray */}
        {showOver ? (
          <AnswerDock
            className="-mx-3 sm:mx-0 lg:col-start-2 lg:self-start" good last onNext={finish} title={t("atlasblast.over.title")}
            answer={t("atlasblast.over.line", { lines: formatNumber(game.lines, locale), placed: formatNumber(game.placed, locale) })}
          >
            <p className="hidden sm:block">{t("atlasblast.over.detail")}</p>
          </AnswerDock>
        ) : (
          <div className="grid grid-cols-3 gap-2 [--cell:clamp(13px,2.35dvh,17px)] lg:col-start-2 lg:mt-2 lg:self-start lg:[--cell:19px]">
            {game.tray.map((piece, slot) => {
              if (!piece) return <div key={`empty-${slot}`} className="min-h-[calc(5*var(--cell)+3.6rem)] rounded-2xl border-2 border-dashed border-border/80"><span className="sr-only">{t("atlasblast.pieceUsed", { n: slot + 1 })}</span></div>;
              const shape = trayShape(piece);
              const noRoom = !fits[slot].any;
              const rotateHint = fits[slot].any && !fits[slot].now;
              const isSelected = hand === slot;
              const known = piece.naming !== "unknown";
              const text = t("atlasblast.piece", { n: slot + 1, country: known ? name(piece.cca3) : t("atlasblast.pieceUnknown"), cells: shape.cells.length })
                + (noRoom ? `, ${t("atlasblast.pieceNoRoom")}` : rotateHint ? `, ${t("atlasblast.rotateToFit")}` : "");
              return (
                <div key={piece.index} className={cn("relative flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 bg-card transition-[border-color,box-shadow] duration-150", isSelected ? "border-primary shadow-[0_6px_18px_-8px_oklch(0.3_0.08_250/.55)]" : "border-transparent shadow-[0_1px_2px_oklch(0.2_0.02_255/.1)] dark:border-border")}>
                  <button
                    ref={(element) => { trayRefs.current[slot] = element; }}
                    type="button"
                    aria-label={text}
                    aria-pressed={isSelected}
                    disabled={game.over}
                    onPointerDown={(event) => onTrayPointerDown(event, slot)}
                    onPointerMove={onTrayPointerMove}
                    onPointerUp={(event) => endDrag(event, false)}
                    onPointerCancel={(event) => endDrag(event, true)}
                    onKeyDown={(event) => onTrayKeyDown(event, slot)}
                    className="relative flex h-[calc(5*var(--cell)+0.75rem)] touch-none select-none items-center justify-center outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <motion.span
                      className={cn("flex", dragSlot === slot && "opacity-20", noRoom && "opacity-45 grayscale")}
                      animate={reducedMotion ? undefined : { scale: isSelected ? 1.05 : 0.94 }}
                      transition={{ duration: 0.15 }}
                    >
                      <PieceBlocks shape={shape} flag={flagOf(piece)} fit={5} showOutline={piece.rotation === 0} />
                    </motion.span>
                    {piece.rotation !== 0 && (
                      <span aria-hidden title={t("atlasblast.outlineNorth")} className="absolute bottom-0.5 left-1 flex h-8 w-8 items-center justify-center rounded-lg bg-muted p-1">
                        <CountryOutline shape={shape} className="max-h-full max-w-full" />
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={t("atlasblast.rotate", { n: slot + 1 })}
                    disabled={game.over || noRoom}
                    onClick={() => rotate(slot)}
                    className={cn("flex h-11 items-center justify-center gap-1.5 border-t border-border/70 px-1 text-[13px] font-semibold leading-tight outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring", noRoom ? "text-danger" : rotateHint ? "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200" : "text-muted-foreground")}
                  >
                    {noRoom ? <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <RotateCw className="h-4 w-4 shrink-0" aria-hidden />}
                    {t(noRoom ? "atlasblast.noRoom" : rotateHint ? "atlasblast.rotateToFit" : "atlasblast.turn")}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <p id="atlas-blast-keys" className="hidden text-pretty text-[13px] leading-relaxed text-muted-foreground lg:col-start-2 lg:pointer-fine:block">{t("atlasblast.keys")}</p>
      </div>

      {/* Dragged piece */}
      {dragSlot !== null && game.tray[dragSlot] && (
        <div ref={floatRef} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50 drop-shadow-[0_12px_18px_oklch(0.2_0.05_255/0.5)]" style={{ "--cell": `${dragCell}px` } as CSSProperties}>
          <PieceBlocks shape={trayShape(game.tray[dragSlot]!)} showOutline={game.tray[dragSlot]!.rotation === 0} flag={flagOf(game.tray[dragSlot]!)} />
        </div>
      )}
    </div>
  );
}

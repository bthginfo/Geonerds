"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { angleOf, clampMinutes, HALF_DAY, keyTurn, minutesOf, partsOf, settled, takeHold, turnTo, type Grip } from "./dial";
import { SunEngine, type Label } from "./engine";
import type { Layout } from "./layout";
import { roundKey, type Round } from "./rounds";
import { wreathSound } from "./sounds";
import { FULL_DAY } from "./sun";

/** On a large screen the picture needs no more than this to look sharp, and older computers stay fluent. */
const MOST_PIXELS = 2_600_000;

/** The picture, and the hand on it: dragging, arrow keys, and the paper labels with the time. */

export type Phase = "ask" | "show" | "told";
export interface StageHandle { /** Turns by so many minutes, from the buttons. */ nudge: (by: number) => void; minutes: () => number }

export function Stage({ ref, round, layout, next, phase, exact, reduced, names, picked, hint, label, spoken, onConfirm, onRest, onSide }: {
  ref: Ref<StageHandle>;
  round: Round;
  layout: Layout;
  /** Painted in the quiet moment after an answer. */
  next?: { round: Round; layout: Layout };
  phase: Phase;
  exact: boolean;
  reduced: boolean;
  /** Names on the labels, left and right. */
  names: readonly string[];
  /** The half the player has chosen gets a pin, like the guess on the wreath. */
  picked?: number;
  /** One word of help on the label until the player turns the wreath for the first time. */
  hint?: string;
  label: string;
  spoken: (minutes: number) => string;
  onConfirm: () => void;
  onRest: () => void;
  /** A tap on one half of a split wreath. */
  onSide: (side: 0 | 1) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), slider = useRef<HTMLDivElement>(null), tags = useRef<(HTMLDivElement | null)[]>([]);
  const engine = useRef<SunEngine | null>(null), value = useRef(HALF_DAY), grip = useRef<Grip | null>(null), history = useRef<{ at: number; minutes: number }[]>([]), openedAt = useRef(0);
  const [turned, setTurned] = useState(false);
  const turnable = round.kind === "wreath" && phase === "ask";

  const events = useRef({ onRest });
  useEffect(() => { events.current = { onRest }; });

  useEffect(() => {
    if (!canvas.current) return;
    const running = new SunEngine(canvas.current, { labels: (labels) => labels.forEach((entry, index) => writeLabel(tags.current[index], entry)), bloom: wreathSound.bloom, rest: () => events.current.onRest() });
    engine.current = running;
    if (process.env.NODE_ENV !== "production") (window as unknown as { __midsummer?: unknown }).__midsummer = running;
    return () => { running.destroy(); engine.current = null; };
  }, []);
  useEffect(() => { if (engine.current) engine.current.reduced = reduced; }, [reduced]);
  useEffect(() => { engine.current?.place(round, layout, Math.min(2, window.devicePixelRatio || 1, Math.max(1, Math.sqrt(MOST_PIXELS / (layout.width * layout.height))))); }, [round, layout]);

  const show = useCallback((minutes: number) => {
    slider.current?.setAttribute("aria-valuenow", String(minutes));
    slider.current?.setAttribute("aria-valuetext", spoken(minutes));
  }, [spoken]);
  const turn = useCallback((minutes: number, held: boolean) => {
    const before = value.current;
    engine.current?.turn(minutes, held);
    if (minutes === before) return;
    value.current = minutes;
    show(minutes);
    setTurned(true);
    if (Math.floor(before / 60) !== Math.floor(minutes / 60)) { haptic.tap(); wreathSound.hour(minutes / 60); }
  }, [show]);
  useImperativeHandle(ref, () => ({ nudge: (by) => turn(clampMinutes(value.current + by), false), minutes: () => value.current }), [turn]);

  useEffect(() => {
    value.current = HALF_DAY;
    grip.current = null;
    openedAt.current = performance.now();
    show(HALF_DAY);
    slider.current?.focus({ preventScroll: true });
  }, [round, show]);
  useEffect(() => {
    if (phase !== "show") return;
    grip.current = null;
    wreathSound.dusk();
    engine.current?.reveal(exact);
    const skip = (event: globalThis.KeyboardEvent) => { if (!event.repeat && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); engine.current?.skip(); } };
    // Not the key press that gave the answer.
    const timer = window.setTimeout(() => window.addEventListener("keydown", skip), 200);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", skip); };
  }, [phase, exact]);
  useEffect(() => {
    if (phase !== "told" || !next) return;
    const timer = window.setTimeout(() => engine.current?.prepare(next.round, next.layout), 260);
    return () => window.clearTimeout(timer);
  }, [phase, next]);

  const spot = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left - layout.x, y = event.clientY - box.top - layout.y;
    return { angle: angleOf(x, y), away: Math.hypot(x, y) / layout.radius };
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (phase === "show") { engine.current?.skip(); return; }
    if (phase !== "ask") return;
    if (round.kind === "duel") { const box = event.currentTarget.getBoundingClientRect(); onSide(event.clientX - box.left < box.width / 2 ? 0 : 1); return; }
    if (!turnable) return;
    const { angle, away } = spot(event);
    // Close to the middle an angle means nothing.
    if (away < 0.42 || away > 1.75) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grip.current = takeHold(angle, value.current);
    const minutes = minutesOf(grip.current);
    history.current = [{ at: event.timeStamp, minutes }];
    slider.current?.focus({ preventScroll: true });
    turn(minutes, true);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!grip.current) return;
    const { angle, away } = spot(event);
    if (away < 0.2) return;
    grip.current = turnTo(grip.current, angle);
    const minutes = minutesOf(grip.current);
    history.current = [...history.current.slice(-24), { at: event.timeStamp, minutes }];
    turn(minutes, true);
  };
  const lift = (event: PointerEvent<HTMLDivElement>) => {
    if (!grip.current) return;
    grip.current = null;
    turn(settled(history.current, event.timeStamp), false);
  };
  const onKey = (event: KeyboardEvent) => {
    if (!turnable || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat && performance.now() - openedAt.current > 350) onConfirm();
      return;
    }
    const minutes = keyTurn(event.key, value.current);
    if (minutes === null) return;
    event.preventDefault();
    turn(minutes, false);
  };

  const { radius: R, x, y } = layout;
  return (
    <div className={cn("absolute left-0 top-0 overflow-hidden", turnable && "cursor-grab touch-none active:cursor-grabbing", round.kind === "duel" && phase === "ask" && "cursor-pointer")} style={{ width: layout.width, height: layout.height }} onPointerDown={press} onPointerMove={drag} onPointerUp={lift} onPointerCancel={lift} onContextMenu={(event) => event.preventDefault()}>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      {turnable
        ? <div ref={slider} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={FULL_DAY} aria-valuenow={HALF_DAY} aria-valuetext={spoken(HALF_DAY)} aria-orientation="vertical" onKeyDown={onKey} className="pointer-events-none absolute rounded-full outline-none focus-visible:ring-4 focus-visible:ring-white focus-visible:ring-offset-3 focus-visible:ring-offset-[#2b3a78]" style={{ left: x - R * 1.24, top: y - R * 1.24, width: R * 2.48, height: R * 2.48 }} />
        : <div role="img" aria-label={label} className="absolute inset-0" />}
      {names.map((name, index) => (
        <div key={`${roundKey(round)}-${index}`} ref={(element) => { tags.current[index] = element; }} data-name={name} aria-hidden className="group pointer-events-none absolute left-0 top-0 opacity-0 will-change-transform">
          <div className="-translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl bg-[#fffdf6] px-3.5 py-1.5 text-center text-[#26336d] shadow-[0_3px_10px_-2px_rgba(24,30,82,.45)]">
            <span className="hidden items-center justify-center gap-1.5 text-[13px] font-semibold leading-tight group-data-[named]:flex">{picked === index && <span className="h-2.5 w-2.5 rounded-full bg-[#2b3a78] ring-2 ring-[#2b3a78]/25" />}{name}</span>
            <span className="flex items-baseline justify-center gap-1 font-display font-bold leading-none tabular-nums group-data-[quiet]:hidden">
              <span data-hours className="text-[34px]">12</span><span className="text-lg">h</span><span data-minutes className="ml-0.5 text-[34px]">00</span><span className="text-lg">min</span>
            </span>
            {hint && !turned && turnable && <span className="block pb-0.5 pt-1 text-[13px] font-semibold leading-tight">{hint}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

function writeLabel(element: HTMLElement | null | undefined, { x, y, minutes, name }: Label) {
  if (!element) return;
  element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  element.style.opacity = "1";
  element.toggleAttribute("data-named", name);
  element.toggleAttribute("data-quiet", minutes === null);
  if (minutes === null) return;
  const time = partsOf(minutes), hours = element.querySelector("[data-hours]"), rest = element.querySelector("[data-minutes]");
  if (hours) hours.textContent = String(time.hours);
  if (rest) rest.textContent = String(time.minutes).padStart(2, "0");
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { lampRect, placeLabels } from "./labels";
import { cascade, hit, layoutBoard, readingOrder, toward, type Box, type Point } from "./layout";
import { countBits, has, members, type Bits } from "./lights";
import type { Round } from "./generator";
import { LampScene, STEP } from "./scene";
import { lampSound } from "./sounds";

const ARROWS: Record<string, Point> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/** The map with its lamps: a canvas for the eye, buttons in the same places for keyboard and screen reader. */
export function BoardMap({ round, dark, powder, origin, hint, lines, focus, onFocus, onTap, playing, feast, free, reduced, title, mapNames, describe }: {
  round: Round;
  dark: Bits;
  powder: Bits;
  /** Where the last change came from. */
  origin: number | null;
  hint: number | null;
  /** Shows which lamps belong to the country under the finger. */
  lines: boolean;
  focus: number | null;
  onFocus: (index: number | null) => void;
  onTap: (index: number) => void;
  playing: boolean;
  /** All lamps are lit: milliseconds until the light runs over the map, null before. */
  feast: number | null;
  /** The part of the map that is not covered by question and buttons. */
  free: Box | null;
  reduced: boolean;
  title: string;
  mapNames: readonly (readonly string[])[];
  describe: (index: number) => string;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<LampScene | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const fingers = useRef(new Map<number, number | null>());
  const shown = useRef<{ layout: unknown; dark: Bits } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number; font: string } | null>(null);

  useEffect(() => {
    const box = wrapper.current!, font = getComputedStyle(box).getPropertyValue("--font-signs").trim() || "sans-serif";
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight, font });
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    // Names are placed by their width, so once more when the typeface has arrived.
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, []);

  const [left, top, right, bottom] = free ?? [0, 0, 0, 0];
  const layout = useMemo(() => (size && right > left && bottom > top ? layoutBoard(round.board, size.width, size.height, [left, top, right, bottom]) : null), [round, size, left, top, right, bottom]);
  const labels = useMemo(() => {
    if (!layout || !size) return [];
    const pen = document.createElement("canvas").getContext("2d")!;
    pen.font = `600 ${layout.text}px ${size.font}`;
    return placeLabels(layout, mapNames, (text) => pen.measureText(text).width);
  }, [layout, size, mapNames]);
  const order = useMemo(() => (layout ? readingOrder(layout) : []), [layout]);

  const font = size?.font;
  useEffect(() => {
    if (!font || !canvas.current) return;
    const own = new LampScene(canvas.current, { font, reduced });
    scene.current = own;
    return () => { own.destroy(); scene.current = null; shown.current = null; };
  }, [font, reduced]);

  // The picture follows the game: a new board stands there at once, a change runs from the tapped country outwards.
  useEffect(() => {
    if (!scene.current || !layout) return;
    const before = shown.current;
    if (before?.layout !== layout) scene.current.setLayout(layout, labels, dark);
    else if (before.dark !== dark) {
      const changed = cascade(layout, origin, members(before.dark ^ dark));
      scene.current.switchLamps(changed, origin);
      lampSound.turn(changed.map((index) => !has(dark, index)), layout.spots.length - countBits(before.dark), reduced ? 0 : STEP / 1000);
    }
    shown.current = { layout, dark };
  }, [layout, labels, dark, origin, reduced, font]);
  useEffect(() => {
    scene.current?.setView({ powder, focus: playing ? focus : null, hint: playing ? hint : null, lines: lines && playing && focus !== null ? round.neighbours[focus] : [] });
  }, [powder, focus, hint, lines, playing, round, layout, reduced, font]);
  useEffect(() => { if (feast !== null && layout) scene.current?.celebrate(origin ?? 0, feast); }, [feast, layout, origin, reduced, font]);

  // Keyboard players go on where they are: on the new map.
  useEffect(() => { wrapper.current?.focus({ preventScroll: true }); }, [round]);

  const at = (event: React.PointerEvent) => { const box = wrapper.current!.getBoundingClientRect(); return layout ? hit(layout, event.clientX - box.left, event.clientY - box.top, labels) : null; };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const side = ARROWS[event.key];
    if (!side || !layout || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    const here = buttons.current.indexOf(document.activeElement as HTMLButtonElement);
    const next = here < 0 ? order[0] : toward(layout, here, side, round.neighbours[here]);
    if (next !== null) buttons.current[next]?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={wrapper} role="group" aria-label={title} tabIndex={-1}
      className={cn("absolute inset-0 touch-none select-none outline-none [-webkit-touch-callout:none]", playing && focus !== null && "cursor-pointer")}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button > 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const index = at(event);
        fingers.current.set(event.pointerId, index);
        onFocus(index);
      }}
      onPointerMove={(event) => {
        const pressed = fingers.current.has(event.pointerId);
        if (!pressed && event.pointerType !== "mouse") return;
        const index = at(event);
        if (pressed) fingers.current.set(event.pointerId, index);
        if (index !== focus) onFocus(index);
      }}
      onPointerUp={(event) => {
        if (!fingers.current.delete(event.pointerId)) return;
        const index = at(event);
        lampSound.wake();
        if (event.pointerType !== "mouse") onFocus(null);
        if (index !== null) onTap(index);
      }}
      onPointerCancel={(event) => { fingers.current.delete(event.pointerId); onFocus(null); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") onFocus(null); }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full" />
      {layout && order.map((index) => {
        const [x1, y1, x2, y2] = lampRect(layout, layout.spots[index].lamp);
        return (
          <button
            key={`${round.key}-${layout.spots[index].code}`} ref={(node) => { buttons.current[index] = node; }}
            type="button" data-code={layout.spots[index].code} aria-label={describe(index)} aria-disabled={!playing}
            onClick={() => { if (playing) onTap(index); }}
            onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) onFocus(index); }}
            onBlur={() => onFocus(null)}
            className="pointer-events-none absolute rounded-xl outline-none! focus-visible:shadow-[0_0_0_2.5px_#fff,0_0_0_4.5px_rgba(24,12,66,.8)]"
            style={{ left: x1, top: y1, width: x2 - x1, height: y2 - y1 - 2 }}
          />
        );
      })}
    </div>
  );
}

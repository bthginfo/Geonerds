"use client";

import { useMemo, useRef, useState } from "react";
import type { Thing } from "./touch";
import css from "./atlas.module.css";

const ROW = 46;
/** Rows from top to bottom, in each from left to right. */
const reading = (a: Thing, b: Thing) => Math.floor(a.at[1] / ROW) - Math.floor(b.at[1] / ROW) || a.at[0] - b.at[0];
const WAYS: Record<string, readonly [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

/**
 * The things on the map once more as buttons, for the keyboard and for screen readers.
 * They let every finger through; taps are read from the map itself.
 */
export function Overlay({ things, labelOf, checked, checkedWord, label, disabled, onPick }: {
  things: readonly Thing[]; labelOf: (thing: Thing) => string; checked: readonly string[]; checkedWord: string; label: string; disabled: boolean; onPick: (thing: Thing) => void;
}) {
  const order = useMemo(() => [...things].sort(reading), [things]), buttons = useRef(new Map<string, HTMLButtonElement>());
  const [chosen, setChosen] = useState<string | null>(null), current = order.some((thing) => thing.id === chosen) ? chosen : order[0]?.id;
  const go = (thing: Thing | undefined) => { if (!thing) return; setChosen(thing.id); buttons.current.get(thing.id)?.focus({ preventScroll: true }); };
  const onKey = (event: React.KeyboardEvent, thing: Thing) => {
    const way = WAYS[event.key], index = order.indexOf(thing);
    if (event.key === "Home") { event.preventDefault(); go(order[0]); return; }
    if (event.key === "End") { event.preventDefault(); go(order[order.length - 1]); return; }
    if (!way) return;
    event.preventDefault();
    const ahead = order.filter((one) => one !== thing).map((one) => { const dx = one.at[0] - thing.at[0], dy = one.at[1] - thing.at[1], along = dx * way[0] + dy * way[1], aside = Math.abs(dx * way[1] - dy * way[0]); return { one, along, cost: along + aside * 2.2 }; }).filter(({ along }) => along > 3).sort((a, b) => a.cost - b.cost);
    go(ahead[0]?.one ?? order[(index + (way[0] + way[1] > 0 ? 1 : order.length - 1)) % order.length]);
  };
  return (
    <div role="group" aria-label={label} className={css.overlay}>
      {order.map((thing) => {
        const [x0, y0, x1, y1] = thing.marks[0] ? thing.marks.reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])] as const) : [thing.at[0] - 20, thing.at[1] - 14, thing.at[0] + 20, thing.at[1] + 14];
        return (
          <button
            key={thing.id} type="button" data-thing={thing.id} aria-disabled={disabled} tabIndex={thing.id === current ? 0 : -1}
            ref={(element) => { if (element) buttons.current.set(thing.id, element); else buttons.current.delete(thing.id); }}
            aria-label={`${labelOf(thing)}${checked.includes(thing.id) ? `, ${checkedWord}` : ""}`}
            className={css.thing} style={{ left: x0 - 5, top: y0 - 5, width: x1 - x0 + 10, height: y1 - y0 + 10 }}
            onFocus={() => setChosen(thing.id)} onKeyDown={(event) => onKey(event, thing)} onClick={() => { if (!disabled) onPick(thing); }}
          />
        );
      })}
    </div>
  );
}

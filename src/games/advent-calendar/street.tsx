"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { STREETS, streetSlots, type OpenedDoors, type Slot, type Street } from "./calendar";
import { Motif } from "./motifs";
import type { Puzzle } from "./puzzles";
import { HOUSES, slotBox, StreetArt, streetSize, type HouseType } from "./street-art";
import css from "./street.module.css";
import type { Texts } from "./texts";

/** Colours of the shutters. */
export const PAINTS: Record<HouseType, string> = { timber: "#2c7a55", bell: "#c8392f", brick: "#2a6190", mansard: "#cf9226" };
export type DoorState = "open" | "today" | "ready" | "shut";

const GOLD_STAR = <svg viewBox="0 0 24 24" aria-hidden className={css.prize}><path d="M12 1.800l3.1 6.7 7.3.9-5.4 5 1.4 7.200L12 18l-6.4 3.600L7 14.400l-5.4-5 7.3-.9Z" fill="#ffd84d" stroke="#8a5200" strokeWidth={1.6} strokeLinejoin="round" /></svg>;

export function useStreet(): [React.RefObject<HTMLDivElement | null>, Street] {
  const ref = useRef<HTMLDivElement>(null);
  const [street, setStreet] = useState<Street>("tall");
  useEffect(() => {
    const element = ref.current; if (!element) return;
    const observer = new ResizeObserver(([entry]) => { const { width, height } = entry.contentRect; if (width && height) setStreet(width / height > 1.15 ? "wide" : "tall"); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, street];
}
export const houseOf = (street: Street, seed: string, door: number): HouseType => HOUSES[street][streetSlots(street, seed).find((slot) => slot.door === door)!.house];

const shapes = (slot: Slot, type: HouseType) => (slot.place === "gate" ? ["50% 50% 0 0 / 62% 62% 0 0", "100% 0 0 0 / 62% 0 0 0", "0 100% 0 0 / 0 62% 0 0"] : type === "bell" || type === "mansard" ? ["50% 50% 0 0 / 16% 16% 0 0", "100% 0 0 0 / 16% 0 0 0", "0 100% 0 0 / 0 16% 0 0"] : ["2px", "2px 0 0 2px", "0 2px 2px 0"]);

/** The houses with their 24 doors. */
export function Houses({ street, seed, puzzles, opened, stateOf, opening, feast, texts, onDoor, onShut }: {
  street: Street; seed: string; puzzles: readonly Puzzle[]; opened: OpenedDoors; stateOf: (door: number) => DoorState;
  /** Its shutters are swinging open. */
  opening: number | null; feast: boolean; texts: Texts; onDoor: (door: number, element: HTMLElement) => void; onShut: (door: number) => void;
}) {
  const slots = streetSlots(street, seed), { width, height } = streetSize(street), shaking = useRef<Record<number, HTMLElement | null>>({});
  const inOrder = [...slots].sort((a, b) => a.door - b.door);

  /** The arrow keys go to the next door in that direction. */
  const walk = (event: React.KeyboardEvent, from: Slot) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!way) return;
    event.preventDefault();
    const middle = (slot: Slot) => { const box = slotBox(slot, street); return [box.x + box.w / 2, box.y + box.h / 2]; }, [x, y] = middle(from);
    const next = slots.map((slot) => { const [a, b] = middle(slot), along = (a - x) * way[0] + (b - y) * way[1], aside = Math.abs((a - x) * way[1] + (b - y) * way[0]); return { slot, along, cost: along + aside * 2.2 }; }).filter(({ along }) => along > 20).sort((a, b) => a.cost - b.cost)[0];
    if (next) shaking.current[next.slot.door]?.focus({ preventScroll: true });
  };

  return <div className={cn(css.houses, feast && css.feast)} style={{ "--ratio": width / height, "--w": width } as React.CSSProperties} role="group" aria-label={texts.street}>
    <StreetArt street={street} slots={slots} lit={Object.keys(opened).length} className={css.art} />
    {inOrder.map((slot) => {
      const box = slotBox(slot, street), type = HOUSES[street][slot.house], state = opening === slot.door ? "open" : stateOf(slot.door), known = opened[slot.door], [shape, shapeLeft, shapeRight] = shapes(slot, type);
      return <button
        key={slot.door} type="button" ref={(element) => { shaking.current[slot.door] = element; }} data-door={slot.door} data-state={state} aria-disabled={state === "shut"}
        aria-label={`${texts.door(slot.door)}, ${known ? (known.good ? texts.doorGood : texts.doorTried) : state === "today" ? texts.doorToday : state === "ready" ? texts.doorReady : texts.doorShut}`}
        className={cn(css.door, slot.place === "gate" && css.gate, state === "open" && css.open, (state === "ready" || state === "today") && css.ready, state === "today" && css.today, state === "shut" && css.shut)}
        style={{ left: `${(box.x / width) * 100}%`, top: `${(box.y / height) * 100}%`, width: `${(box.w / width) * 100}%`, height: `${(box.h / height) * 100}%`, "--paint": PAINTS[type], "--shape": shape, "--shape-left": shapeLeft, "--shape-right": shapeRight, "--n": slot.door } as React.CSSProperties}
        onKeyDown={(event) => walk(event, slot)}
        onClick={(event) => {
          if (state !== "shut") return onDoor(slot.door, event.currentTarget);
          const element = event.currentTarget;
          element.classList.remove(css.shake); void element.offsetWidth; element.classList.add(css.shake);
          onShut(slot.door);
        }}
      >
        <span className={css.lightup} />
        <span className={css.room}>{state === "open" && <Motif kind={puzzles[slot.door - 1].kind} />}</span>
        <span className={cn(css.leaf, css.left)}><span className={css.plate}>{slot.door}</span></span>
        <span className={cn(css.leaf, css.right)} />
        {known?.good && state === "open" && GOLD_STAR}
      </button>;
    })}
  </div>;
}

export const floorsOf = (street: Street) => STREETS[street].floors;

/** Sky, hills and firs behind the houses. The same picture for everybody, so it is drawn only once. */
const DOTS = Array.from({ length: 70 }, (_, i) => ({ x: ((i * 61.8) % 100).toFixed(1), y: ((i * 37.3) % 62).toFixed(1), r: 0.09 + ((i * 7) % 5) * 0.035 }));
export function Night() {
  return <>
    <svg className={css.stars} viewBox="0 0 100 100" preserveAspectRatio="xMidYMin slice" aria-hidden>{DOTS.map((dot, i) => <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill="#fff" opacity={0.85} />)}</svg>
    <span className={css.moon} />
    <svg className={css.hills} viewBox="0 0 1200 400" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path d="M0 170C150 90 260 60 400 130C520 60 700 20 860 120C980 70 1100 80 1200 140V400H0Z" fill="#6a68ae" /><path d="M0 230C180 140 330 190 480 210C660 120 820 160 960 220C1060 180 1140 190 1200 210V400H0Z" fill="#8d90cc" />
      <g fill="#2a3377">{[30, 74, 116, 180, 236, 950, 1004, 1062, 1110, 1170].map((x, i) => { const y = 260 + (i % 3) * 16, s = 1 + (i % 4) * 0.24; return <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-70L16-42H9L22-20H12L28 6H-28L-12-20H-22L-9-42H-16Z" />; })}</g>
      <g fill="#dfe7ff">{[30, 74, 116, 180, 236, 950, 1004, 1062, 1110, 1170].map((x, i) => { const y = 260 + (i % 3) * 16, s = 1 + (i % 4) * 0.24; return <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-72L11-52C5-49 3-55 0-53C-3-55-5-49-11-52ZM-9-42C-3-38 3-38 9-42L16-30C8-27 5-33 0-31C-5-33-8-27-16-30Z" />; })}</g>
      <path d="M0 292C200 240 420 300 620 280C820 250 1000 270 1200 290V400H0Z" fill="#cdd8f5" />
    </svg>
  </>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { getCountryByCca3 } from "@/data/countries";
import { countryName } from "@/data/countries";
import { cn } from "@/lib/utils";
import type { Letters } from "../puzzles";
import { DoorStage, Flag, Quiet, Remark, tap, useDoor, type BoardProps } from "./kit";

const TRIES = 3;
const STAR = "M20 1.500L25.6 10.300L36 10.700L31.2 20L36 29.300L25.6 29.700L20 38.500L14.4 29.700L4 29.300L8.8 20L4 10.700L14.4 10.300Z";
function Biscuit({ letter, faint = false }: { letter?: string; faint?: boolean }) {
  return <svg viewBox="0 0 40 40" aria-hidden className="h-full w-full">{letter ? <><path d={STAR} transform="translate(0 1.6)" fill="#5f2c0d" stroke="#5f2c0d" strokeWidth={2.6} strokeLinejoin="round" /><path d={STAR} fill={faint ? "#8a6242" : "#a9612c"} stroke={faint ? "#8a6242" : "#a9612c"} strokeWidth={2.6} strokeLinejoin="round" /><path d={STAR} transform="translate(3.6 3.6) scale(.82)" fill="#fffaf0" /><text x={20} y={26.2} textAnchor="middle" fontSize={17} fontWeight={800} fill="#4a2208" style={{ fontFamily: "var(--font-display), system-ui" }}>{letter}</text></> : <path d={STAR} fill="none" stroke="#7a4a21" strokeWidth={1.8} strokeDasharray="3 3" strokeLinejoin="round" opacity={0.75} />}</svg>;
}

/** A capital from cinnamon stars. Letters in the right place stay after a wrong try. */
export function LettersBoard({ puzzle, onDone, done }: BoardProps<Letters>) {
  const { locale, texts } = useDoor(), word = [...puzzle.word[locale]], tiles = [...puzzle.tiles[locale]], country = getCountryByCca3(puzzle.land)!;
  const [slots, setSlots] = useState<(number | null)[]>(() => word.map(() => null)), [fixed, setFixed] = useState<boolean[]>(() => word.map(() => false)), [misses, setMisses] = useState(0), [note, setNote] = useState("");
  const lock = useRef(false);
  const settle = (next: (number | null)[]) => {
    setSlots(next); setNote("");
    if (next.includes(null)) return;
    if (next.every((tile, i) => tiles[tile!] === word[i])) { onDone({ good: true, quality: 1 - misses * 0.35 }); return; }
    const missed = misses + 1;
    setMisses(missed);
    if (missed >= TRIES) { onDone({ good: false, quality: 0.3 }); return; }
    lock.current = true; setNote(texts.letters.wrong);
    window.setTimeout(() => { const right = next.map((tile, i) => tiles[tile!] === word[i]); setFixed(right); setSlots(next.map((tile, i) => (right[i] ? tile : null))); lock.current = false; }, 750);
  };
  const place = (tile: number) => { if (done || lock.current || slots.includes(tile)) return; const free = slots.indexOf(null); if (free < 0) return; tap(); settle(slots.map((old, i) => (i === free ? tile : old))); };
  const back = () => { if (done || lock.current) return; const last = slots.findLastIndex((tile, i) => tile !== null && !fixed[i]); if (last >= 0) { tap(); setSlots(slots.map((old, i) => (i === last ? null : old))); } };
  const keys = useRef({ place, back });
  useEffect(() => { keys.current = { place, back }; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('[role="dialog"]')) return;
      if (event.key === "Backspace") { event.preventDefault(); keys.current.back(); return; }
      const wanted = event.key.toUpperCase();
      if (wanted.length === 1) { const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-letter="${CSS.escape(wanted)}"]:not(:disabled)`); if (buttons[0]) { event.preventDefault(); keys.current.place(Number(buttons[0].dataset.tile)); } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const size = `min(${(94 / word.length).toFixed(1)}cqw, 27cqh, 76px)`;
  return <DoorStage ask={puzzle.ask[locale]} picture={<div className="flex h-full w-full flex-col items-center justify-evenly p-[3cqmin]">
    <div className="flex items-center gap-3 rounded-2xl bg-[#fffaf0] py-2 pl-2.5 pr-5 text-[#3a2412] shadow-[0_10px_22px_-10px_rgb(70_30_0/.7)]"><Flag cca3={puzzle.land} className="w-[clamp(48px,17cqmin,92px)] rounded-md" /><span className="font-display text-[clamp(1.2rem,7cqmin,2.1rem)] font-bold leading-tight">{countryName(country, locale)}</span></div>
    <div className={cn("flex justify-center", note && "animate-shake")} role="group" aria-label={puzzle.ask[locale]}>
      {word.map((letter, i) => { const tile = slots[i], shown = done ? letter : tile === null ? undefined : tiles[tile]; return <button key={i} type="button" disabled={done || tile === null || fixed[i]} aria-label={`${texts.letters.slot(i + 1)}: ${shown ?? texts.letters.empty}`} onClick={() => { if (!lock.current) { tap(); setSlots(slots.map((old, at) => (at === i ? null : old))); } }} style={{ width: size, height: size }} className="rounded-lg p-px focus-visible:outline-2 focus-visible:outline-[#1a2352]"><Biscuit letter={shown} faint={done && (tile === null || tiles[tile] !== letter)} /></button>; })}
    </div>
  </div>}>
    <Remark>{note}</Remark>
    <div className="mx-auto grid gap-1.5" style={{ gridTemplateColumns: `repeat(${tiles.length > 6 ? Math.ceil(tiles.length / 2) : tiles.length}, auto)` }}>
      {tiles.map((letter, tile) => <button key={tile} type="button" data-letter={letter} data-tile={tile} disabled={done || slots.includes(tile)} onClick={() => place(tile)} className={cn("h-13 w-13 rounded-2xl bg-white/10 p-1 transition-[transform,opacity] enabled:hover:bg-white/20 enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none", slots.includes(tile) && "opacity-20")} aria-label={letter}><Biscuit letter={letter} /></button>)}
    </div>
    <div className="flex justify-between gap-2"><Quiet onClick={() => onDone({ good: false, quality: 0 })}>{texts.giveUp}</Quiet><Quiet onClick={back} disabled={!slots.some((tile, i) => tile !== null && !fixed[i])}><Delete className="h-5 w-5" aria-hidden />{texts.undo}</Quiet></div>
  </DoorStage>;
}

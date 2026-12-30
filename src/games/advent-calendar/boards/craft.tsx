"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { getCountryByCca3 } from "@/data/countries";
import { countryName } from "@/data/countries";
import { cn } from "@/lib/utils";
import { WOOL, type Wool } from "../lore";
import { capitalOf, nameOf, type Candles, type Memory, type Ribbons, type Scarf, type Swap } from "../puzzles";
import { Check, DoorStage, Flag, flagCode, Quiet, Remark, tap, useDoor, type BoardProps } from "./kit";
import { Outside } from "./pick";

// ── Knitting a flag ───────────────────────────────────────────────────

export function ScarfBoard({ puzzle, onDone, done }: BoardProps<Scarf>) {
  const { locale, texts, reduced } = useDoor(), id = useId(), [stripes, setStripes] = useState<(Wool | null)[]>([null, null, null]), [tried, setTried] = useState(false), [note, setNote] = useState("");
  const shown = done ? puzzle.stripes : stripes, upright = puzzle.upright;
  const knit = (wool: Wool) => { const free = stripes.indexOf(null); if (free < 0) return; tap(); setNote(""); setStripes(stripes.map((old, i) => (i === free ? wool : old))); };
  const check = () => {
    const right = stripes.map((wool, i) => wool === puzzle.stripes[i]), count = right.filter(Boolean).length;
    if (count === 3) return onDone({ good: true, quality: tried ? 0.45 : 1 });
    if (tried) return onDone({ good: false, quality: count / 4 });
    setTried(true); setNote(texts.scarf.right(count)); setStripes(stripes.map((wool, i) => (right[i] ? wool : null)));
  };
  const box = (i: number) => (upright ? { x: i * 100, y: 0, width: 100, height: 200 } : { x: 0, y: (i * 200) / 3, width: 300, height: 200 / 3 });
  return <DoorStage ask={<><span className="mb-1 block text-amber-100">{nameOf(puzzle.land)[locale]}</span>{puzzle.ask[locale]}</>} picture={<div className="relative grid h-full w-full place-items-center">
    <svg viewBox="-34 -22 368 244" className="h-[92cqh] w-[94cqw] drop-shadow-[0_12px_14px_rgb(90_40_0/.45)]" role="group" aria-label={puzzle.ask[locale]}>
      <defs>{shown.map((wool, i) => wool && <pattern key={i} id={`${id}${i}`} width={12} height={12} patternUnits="userSpaceOnUse"><path d="M0 0h12v12H0Z" fill={WOOL[wool].hex} /><path d="M6 11.5C2 9 .5 5 1 0M6 11.5C10 9 11.5 5 11 0" stroke="#fff" strokeOpacity={wool === "black" ? 0.24 : 0.42} strokeWidth={2.6} fill="none" /><path d="M6 12V1" stroke="#000" strokeOpacity={wool === "white" || wool === "yellow" ? 0.2 : 0.3} strokeWidth={1.5} /></pattern>)}</defs>
      <g stroke="#8a5227" strokeWidth={5} strokeLinecap="round"><path d="M-26-10L326-10" /></g><circle cx={-27} cy={-10} r={7} fill="#e8434d" /><circle cx={327} cy={-10} r={7} fill="#e8434d" />
      {shown.map((wool, i) => { const { x, y, width, height } = box(i); return <g key={i} role={done ? undefined : "button"} tabIndex={done || !wool ? -1 : 0} aria-label={`${texts.scarf.stripe(i + 1)}: ${wool ? WOOL[wool][locale] : texts.scarf.open}`} className={cn("outline-none [&:focus-visible>rect]:stroke-[#1a2352]", wool && !done && "cursor-pointer")}
        onClick={() => { if (!done && wool) { tap(); setStripes(stripes.map((old, at) => (at === i ? null : old))); } }} onKeyDown={(event) => { if (!done && wool && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setStripes(stripes.map((old, at) => (at === i ? null : old))); } }}>
        <rect x={x} y={y} width={width} height={height} fill={wool ? `url(#${id}${i})` : "rgb(255 250 240 / .5)"} stroke={wool ? "transparent" : "#8a5227"} strokeWidth={wool ? 4 : 2} strokeDasharray={wool ? undefined : "7 7"}>{wool && !reduced && !done && <animate attributeName={upright ? "height" : "width"} from="0" to={upright ? height : width} dur=".45s" />}</rect>
        {!wool && <text x={x + width / 2} y={y + height / 2 + 8} textAnchor="middle" fontSize={24} fontWeight={800} fill="#7a4a21">{i + 1}</text>}
      </g>; })}
      {stripes.every(Boolean) || done ? <path d={Array.from({ length: 21 }, (_, i) => `M${6 + i * 14.4} 201v15`).join("")} stroke={WOOL[shown[2] ?? "white"].hex} strokeWidth={4} strokeLinecap="round" /> : null}
    </svg>
  </div>}>
    <Remark>{note}</Remark>
    <div className="flex justify-between gap-1.5">{puzzle.balls.map((wool) => <button key={wool} type="button" onClick={() => knit(wool)} aria-label={WOOL[wool][locale]} className="grid min-h-14 min-w-0 flex-1 place-items-center rounded-2xl bg-white/10 p-1.5 enabled:hover:bg-white/20 enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-white motion-reduce:enabled:active:scale-100">
      <svg viewBox="0 0 40 40" aria-hidden className="h-11 w-11"><circle cx={20} cy={20} r={17} fill={WOOL[wool].hex} stroke="#fff" strokeOpacity={0.35} strokeWidth={1} /><path d="M6 14c9-7 21-8 29-1M4 21c11-8 23-8 33 0M7 29c8-7 19-8 27-2M13 5c-5 9-4 21 1 30M22 3c-5 10-4 23 3 33M30 7c-4 8-4 17 0 25" stroke={wool === "white" || wool === "yellow" ? "#8a6a3a" : "#fff"} strokeOpacity={0.5} strokeWidth={1.7} fill="none" strokeLinecap="round" /></svg>
      <span className="text-[13px] font-semibold leading-tight text-white">{WOOL[wool][locale]}</span></button>)}</div>
    <Check onClick={check} disabled={stripes.includes(null)}>{texts.scarf.knit}</Check>
  </DoorStage>;
}

// ── Presents and tags ─────────────────────────────────────────────────

const PAPER = ["#c8303a", "#1c7a4d", "#2a6190", "#c98a1c"];
export function RibbonsBoard({ puzzle, onDone, done }: BoardProps<Ribbons>) {
  const { locale, texts } = useDoor(), area = useRef<HTMLDivElement>(null), [held, setHeld] = useState<{ side: "land" | "town"; code: string } | null>(null), [tied, setTied] = useState<string[]>([]), [misses, setMisses] = useState(0), [note, setNote] = useState(""), [lines, setLines] = useState<{ code: string; d: string }[]>([]);
  const shown = done ? puzzle.lands : tied;
  const choose = (side: "land" | "town", code: string) => {
    if (done || tied.includes(code)) return;
    tap(); setNote("");
    if (!held || held.side === side) { setHeld(held?.code === code && held.side === side ? null : { side, code }); return; }
    setHeld(null);
    if (held.code !== code) { const missed = misses + 1; setMisses(missed); setNote(texts.ribbons.missed); if (missed >= 4) onDone({ good: false, quality: tied.length / 4 }); return; }
    const all = [...tied, code]; setTied(all);
    if (all.length === puzzle.lands.length) onDone({ good: misses < 3, quality: 1 - misses * 0.3 });
  };
  useLayoutEffect(() => {
    const element = area.current; if (!element) return;
    const draw = () => { const home = element.getBoundingClientRect(); setLines(shown.map((code) => { const [a, b] = ["land", "town"].map((side) => element.querySelector(`[data-side="${side}"][data-code="${code}"]`)!.getBoundingClientRect()), x1 = a.right - home.left - 3, y1 = a.top + a.height / 2 - home.top, x2 = b.left - home.left + 3, y2 = b.top + b.height / 2 - home.top, pull = Math.max(18, (x2 - x1) * 0.55); return { code, d: `M${x1} ${y1}C${x1 + pull} ${y1} ${x2 - pull} ${y2} ${x2} ${y2}` }; })); };
    draw();
    const observer = new ResizeObserver(draw); observer.observe(element);
    return () => observer.disconnect();
  }, [shown]);
  const tile = (side: "land" | "town", code: string) => { const on = shown.includes(code), color = PAPER[puzzle.lands.indexOf(code)], active = held?.side === side && held.code === code; return <button key={code} type="button" data-side={side} data-code={code} disabled={done || on} aria-pressed={active} onClick={() => choose(side, code)}
    className={cn("relative flex min-h-0 w-full flex-1 overflow-hidden rounded-xl border-2 px-2.5 text-left text-[clamp(.88rem,4.3cqmin,1.12rem)] font-bold leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a2352]", side === "land" ? "flex-col items-start justify-center gap-[1cqmin] pr-[13%] text-white" : "items-center gap-2 bg-[#fffaf0] text-[#3a2412]", active ? "scale-[1.03] border-[#1a2352] shadow-lg" : on ? "border-[#ffd76a]" : "border-black/15")} style={side === "land" ? { background: `linear-gradient(90deg, transparent 88%, rgb(255 215 106 / .9) 88% 94%, transparent 94%), ${color}` } : undefined}>
    {side === "land" ? <Flag cca3={code} className="w-[clamp(26px,9.5cqmin,48px)] shrink-0 rounded-[4px]" /> : <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border-2 border-[#8a5227] bg-[#ffcf73]" />}<span className="min-w-0 max-w-full hyphens-auto break-words">{(side === "land" ? nameOf(code) : capitalOf(code))[locale]}</span></button>; };
  return <DoorStage ask={puzzle.ask[locale]} picture={<div ref={area} className="absolute inset-0 grid grid-cols-[1fr_minmax(26px,.32fr)_1fr] p-[3cqmin]">
    <div className="flex flex-col gap-[2.5cqmin]">{puzzle.lands.map((code) => tile("land", code))}</div><span /><div className="flex flex-col gap-[2.5cqmin]">{puzzle.capitals.map((code) => tile("town", code))}</div>
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">{lines.map((line) => <g key={line.code} fill="none" strokeLinecap="round"><path d={line.d} stroke="#5d0f18" strokeWidth={8} opacity={0.5} transform="translate(0 2)" /><path d={line.d} stroke={PAPER[puzzle.lands.indexOf(line.code)]} strokeWidth={7} /><path d={line.d} stroke="#ffe9a0" strokeWidth={2} /></g>)}</svg>
  </div>}>
    <Remark>{note || texts.ribbons.hint}</Remark>
    <div className="flex"><Quiet onClick={() => onDone({ good: false, quality: 0 })}>{texts.giveUp}</Quiet></div>
  </DoorStage>;
}

// ── A broken flag ─────────────────────────────────────────────────────

export function SwapBoard({ puzzle, onDone, done }: BoardProps<Swap>) {
  const { locale, texts } = useDoor(), [tiles, setTiles] = useState(puzzle.tiles), [held, setHeld] = useState<number | null>(null), [moves, setMoves] = useState(0), solved = done || tiles.every((tile, i) => tile === i);
  const choose = (i: number) => {
    if (solved) return;
    tap();
    if (held === null) return setHeld(i);
    setHeld(null);
    if (held === i) return;
    const next = [...tiles]; [next[held], next[i]] = [next[i], next[held]];
    const count = moves + 1; setTiles(next); setMoves(count);
    if (next.every((tile, at) => tile === at)) { const extra = count - puzzle.swaps; window.setTimeout(() => onDone({ good: extra <= 4, quality: 1 - extra * 0.22 }), 350); }
  };
  const order = done ? [0, 1, 2, 3, 4, 5] : tiles, src = `url(/flags-true/${flagCode(puzzle.land)}.svg)`;
  return <DoorStage ask={puzzle.ask[locale]} picture={<div role="group" aria-label={puzzle.ask[locale]} className={cn("grid grid-cols-3 grid-rows-2 transition-[gap] duration-300 motion-reduce:transition-none", solved ? "gap-0" : "gap-[1.5cqmin]")} style={{ width: "min(90cqw, 132cqh)", aspectRatio: 1.5 }}>
    {order.map((tile, i) => <button key={i} type="button" disabled={solved} aria-label={texts.swap.piece(tile + 1)} aria-pressed={held === i} onClick={() => choose(i)} className={cn("min-h-0 min-w-0 bg-no-repeat transition-[scale,box-shadow] focus-visible:z-10 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#1a2352] motion-reduce:transition-none", solved ? "" : "rounded-md shadow-[0_3px_8px_-2px_rgb(70_30_0/.6)]", held === i && "z-10 scale-[1.06] shadow-[0_0_0_4px_#1a2352]")} style={{ backgroundImage: src, backgroundSize: "300% 200%", backgroundPosition: `${(tile % 3) * 50}% ${Math.floor(tile / 3) * 100}%` }} />)}
  </div>}>
    <Remark>{texts.swap.moves(moves)}</Remark>
    <div className="flex"><Quiet onClick={() => onDone({ good: false, quality: 0 })}>{texts.giveUp}</Quiet></div>
  </DoorStage>;
}

// ── Pairs ─────────────────────────────────────────────────────────────

export function MemoryBoard({ puzzle, onDone, done }: BoardProps<Memory>) {
  const { locale, texts, reduced } = useDoor(), [open, setOpen] = useState<number[]>([]), [found, setFound] = useState<string[]>([]), [moves, setMoves] = useState(0), timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const turn = (i: number) => {
    const card = puzzle.cards[i];
    if (done || found.includes(card.land) || open.includes(i)) return;
    tap();
    // A third card turns the two wrong ones back at once.
    window.clearTimeout(timer.current);
    const now = open.length === 2 ? [i] : [...open, i];
    setOpen(now);
    if (now.length < 2) return;
    const count = moves + 1; setMoves(count);
    if (puzzle.cards[now[0]].land !== card.land) { timer.current = window.setTimeout(() => setOpen([]), 1300); return; }
    const pairs = [...found, card.land]; setFound(pairs); setOpen([]);
    if (pairs.length === puzzle.cards.length / 2) window.setTimeout(() => onDone({ good: count <= 16, quality: 1 - Math.max(0, count - 9) / 9 }), reduced ? 0 : 450);
  };
  return <DoorStage ask={puzzle.ask[locale]} picture={<div role="group" aria-label={puzzle.ask[locale]} className="absolute inset-0 grid grid-cols-3 grid-rows-4 gap-[1.8cqmin] p-[2.5cqmin] [@container(min-aspect-ratio:1.15)]:grid-cols-4 [@container(min-aspect-ratio:1.15)]:grid-rows-3">
    {puzzle.cards.map((card, i) => { const pair = done || found.includes(card.land), up = pair || open.includes(i); return <button key={i} type="button" disabled={done || pair} onClick={() => turn(i)} aria-label={`${texts.memory.card(i + 1)}: ${up ? (card.side === "name" ? nameOf(card.land)[locale] : `${locale === "de" ? "Flagge" : "Flag"} ${nameOf(card.land)[locale]}`) : texts.memory.hidden}`} className="group relative min-h-0 min-w-0 outline-none [perspective:600px]">
      <span className={cn("absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] motion-reduce:transition-none", up && "[transform:rotateY(180deg)]")}>
        <span className="absolute inset-0 grid place-items-center rounded-xl border-2 border-[#fff3d0] bg-[#b3242f] [backface-visibility:hidden] group-focus-visible:shadow-[0_0_0_3px_#1a2352]"><svg viewBox="0 0 40 40" aria-hidden className="h-[62%]"><path d="M20 4V36M6 12L34 28M34 12L6 28M20 10l-4-4M20 10l4-4M20 30l-4 4M20 30l4 4M11 15l-5 .5M11 15l-1-5M29 15l5 .5M29 15l1-5M11 25l-5-.5M11 25l-1 5M29 25l5-.5M29 25l1 5" stroke="#fff3d0" strokeWidth={2.2} strokeLinecap="round" fill="none" /></svg></span>
        <span className={cn("absolute inset-0 grid place-items-center overflow-hidden rounded-xl border-2 bg-[#fffaf0] p-1 text-center text-[clamp(.78rem,4.2cqmin,1.1rem)] font-bold leading-tight text-[#3a2412] [backface-visibility:hidden] [transform:rotateY(180deg)]", pair ? "border-[#1c7a4d]" : "border-[#c79a55]")}>{card.side === "name" ? <span className="hyphens-auto break-words">{nameOf(card.land)[locale]}</span> : <Flag cca3={card.land} className="max-h-full w-[82%] rounded-[4px]" />}{pair && <span aria-hidden className="absolute right-1 top-0.5 text-[13px] text-[#1c7a4d]">✓</span>}</span>
      </span></button>; })}
  </div>}>
    <Remark>{texts.memory.moves(moves)}</Remark>
  </DoorStage>;
}

// ── One candle for every neighbour ────────────────────────────────────

const MOST = 10;
export function CandlesBoard({ puzzle, onDone, done }: BoardProps<Candles>) {
  const { locale, texts, reduced } = useDoor(), [lit, setLit] = useState(0), right = puzzle.neighbours.length, shown = done ? right : lit;
  const set = (n: number) => { if (done || n < 0 || n > MOST) return; tap(); setLit(n); };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (done || document.querySelector('[role="dialog"]')) return; if (event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "+") { event.preventDefault(); setLit((n) => Math.min(MOST, n + 1)); } else if (event.key === "ArrowLeft" || event.key === "ArrowDown" || event.key === "-") { event.preventDefault(); setLit((n) => Math.max(0, n - 1)); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done]);
  return <DoorStage night ask={puzzle.ask[locale]} picture={<><Outside /><div className="relative flex h-full w-full flex-col items-center justify-end">
    <div className="flex min-h-0 flex-1 items-center gap-3 px-4 pt-[2cqh] text-white"><Flag cca3={puzzle.land} className="w-[clamp(56px,20cqmin,110px)] rounded-md shadow-lg" /><span className="font-display text-[clamp(1.3rem,8cqmin,2.4rem)] font-bold leading-tight">{countryName(getCountryByCca3(puzzle.land)!, locale)}</span></div>
    {/* A wooden arch with ten candles, as people put it in the window. */}
    <svg viewBox="0 0 400 210" aria-hidden className="max-h-[72cqh] w-full max-w-[36rem] shrink-0">
      <path d="M22 196C34 60 366 60 378 196" fill="none" stroke="#b97b3a" strokeWidth={11} /><path d="M22 196C34 60 366 60 378 196" fill="none" stroke="#e2ab66" strokeWidth={3} />
      <g fill="#7a4a21"><path d="M112 196v-34l14-12 14 12v34ZM262 196v-26h28v26Z" /><path d="M200 196v-60l-9 0 9-14 9 14-9 0M160 196l14-40 14 40ZM216 196l12-32 12 32Z" /></g><path d="M200 140l-22 56h44Z" fill="#7a4a21" /><g fill="#ffd76a"><rect x={121} y={170} width={10} height={12} /><rect x={271} y={176} width={9} height={9} /></g>
      <rect x={8} y={192} width={384} height={14} rx={3} fill="#a5682f" />
      {Array.from({ length: MOST }, (_, i) => { const t = (i + 0.5) / MOST, u = 1 - t, x = u ** 3 * 22 + 3 * u * u * t * 34 + 3 * u * t * t * 366 + t ** 3 * 378, y = u ** 3 * 196 + 3 * u * u * t * 60 + 3 * u * t * t * 60 + t ** 3 * 196, on = i < shown; return <g key={i} transform={`translate(${x.toFixed(1)} ${(y - 6).toFixed(1)})`} className={done ? undefined : "cursor-pointer"} onClick={() => set(i < lit ? i : i + 1)}>
        <rect x={-18} y={-58} width={36} height={64} fill="transparent" /><rect x={-5} y={-24} width={10} height={24} rx={1.5} fill="#fffaf0" /><rect x={-8} y={-3} width={16} height={5} rx={2} fill="#7a4a21" />
        {on ? <><circle cy={-33} r={19} fill="#ffcf73" opacity={0.35} /><path d="M0-24c-5 0-5.5-6 0-15c5.5 9 5 15 0 15Z" fill="#ff9a2f">{!reduced && <animateTransform attributeName="transform" type="scale" values="1 1;1.08 1.12;1 1" dur={`${1.3 + (i % 3) * 0.2}s`} repeatCount="indefinite" additive="sum" />}</path><path d="M0-24c-2.5 0-2.8-3.5 0-8c2.8 4.5 2.5 8 0 8Z" fill="#fff6c8" /></> : <path d="M0-24v-5" stroke="#5b6488" strokeWidth={1.6} strokeLinecap="round" />}
      </g>; })}
    </svg>
  </div></>}>
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-1.5"><button type="button" onClick={() => set(lit - 1)} disabled={lit === 0} aria-label={texts.candles.less} className="grid h-12 w-14 place-items-center rounded-xl bg-white/10 text-white enabled:hover:bg-white/20 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"><Minus className="h-6 w-6" aria-hidden /></button><p role="status" className="font-display text-2xl font-bold tabular-nums text-white">{texts.candles.lit(lit)}</p><button type="button" onClick={() => set(lit + 1)} disabled={lit === MOST} aria-label={texts.candles.more} className="grid h-12 w-14 place-items-center rounded-xl bg-white/10 text-white enabled:hover:bg-white/20 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"><Plus className="h-6 w-6" aria-hidden /></button></div>
    <Check disabled={lit === 0} onClick={() => onDone({ good: lit === right, quality: lit === right ? 1 : Math.abs(lit - right) === 1 ? 0.6 : 0, picked: { label: String(lit) } })}>{texts.check}</Check>
  </DoorStage>;
}

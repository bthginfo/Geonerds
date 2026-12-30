"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoOrthographic, geoPath } from "d3-geo";
import { MapPin } from "lucide-react";
import { tileClass } from "@/components/game/answers";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { cn, formatNumber } from "@/lib/utils";
import { CITIES } from "../lore";
import { directionOf, turnBetween, type Compass, type Flight, type North, type Order } from "../puzzles";
import { Check, DoorStage, Flag, Remark, tap, useDoor, type BoardProps } from "./kit";
import { Outside } from "./pick";

// ── The reindeer and the compass ──────────────────────────────────────

const point = (deg: number, r: number) => [200 + Math.sin((deg * Math.PI) / 180) * r, 200 - Math.cos((deg * Math.PI) / 180) * r];
export function CompassBoard({ puzzle, onDone, done }: BoardProps<Compass>) {
  const { locale, texts } = useDoor(), [turn, setTurn] = useState(0), svg = useRef<SVGSVGElement>(null), off = Math.round(turnBetween(turn, puzzle.bearing));
  const aim = (event: React.PointerEvent) => { const matrix = svg.current?.getScreenCTM(); if (!matrix || done) return; const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()); if (Math.hypot(at.x - 200, at.y - 200) > 14) setTurn((Math.atan2(at.x - 200, 200 - at.y) * 180 / Math.PI + 360) % 360); };
  const keys = (event: React.KeyboardEvent) => { const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageUp: 45, PageDown: -45 }[event.key]; if (step && !done) { event.preventDefault(); setTurn((old) => (old + step + 360) % 360); } };
  const [tx, ty] = point(puzzle.bearing, 179), letters = locale === "de" ? ["N", "O", "S", "W"] : ["N", "E", "S", "W"];
  return <DoorStage night ask={puzzle.ask[locale]} picture={<><Outside />
    <svg ref={svg} viewBox="0 0 400 400" className="relative h-full w-full touch-none select-none outline-none [&:focus-visible>.ring]:opacity-100" role="slider" tabIndex={done ? -1 : 0} aria-label={puzzle.ask[locale]} aria-valuemin={0} aria-valuemax={359} aria-valuenow={Math.round(turn)} aria-valuetext={texts.compass.value(directionOf(turn)[locale])} onKeyDown={keys} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); aim(event); }} onPointerMove={(event) => { if (event.buttons & 1) aim(event); }}>
      <circle className="ring opacity-0" cx={200} cy={200} r={193} fill="none" stroke="#fff" strokeWidth={4} />
      <circle cx={200} cy={200} r={184} fill="#f3f7ff" /><circle cx={200} cy={200} r={184} fill="none" stroke="#c3d1f0" strokeWidth={10} /><circle cx={200} cy={200} r={128} fill="none" stroke="#c3d1f0" strokeWidth={2} strokeDasharray="2 9" strokeLinecap="round" />
      {Array.from({ length: 16 }, (_, i) => { const [x1, y1] = point(i * 22.5, 178), [x2, y2] = point(i * 22.5, i % 4 ? (i % 2 ? 170 : 163) : 158); return <path key={i} d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#6876ad" strokeWidth={i % 2 ? 2 : 4} strokeLinecap="round" />; })}
      {letters.map((letter, i) => { const [x, y] = point(i * 90, 139); return <text key={letter} x={x} y={y + 10} textAnchor="middle" fontSize={30} fontWeight={800} fill={i ? "#1a2352" : "#c8202f"} style={{ fontFamily: "var(--font-display), system-ui" }}>{letter}</text>; })}
      {done && <g><path d={`M200 200L${tx} ${ty}`} stroke="#1c8a52" strokeWidth={9} strokeLinecap="round" strokeDasharray="1 17" /><circle cx={tx} cy={ty} r={17} fill="#1c8a52" stroke="#fff" strokeWidth={4} /><path d={`M${tx - 7} ${ty}l5 6l9-11`} stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>}
      {/* Seen from above: antlers, nose and its tracks in the snow. */}
      <g transform={`rotate(${turn} 200 200)`}>
        <path d="M200 96L216 128H184Z" fill="#c8202f" />{[250, 276, 302].map((y, i) => <g key={y} fill="#a9b9e2"><ellipse cx={i % 2 ? 191 : 209} cy={y} rx={4} ry={6} /></g>)}
        <g transform="translate(200 196)"><ellipse cy={18} rx={23} ry={36} fill="#8a5227" /><ellipse cy={16} rx={11} ry={30} fill="#a8683a" /><path d="M-19-2C-27 10-27 28-20 40M19-2C27 10 27 28 20 40" stroke="#c8202f" strokeWidth={5} fill="none" /><ellipse cy={-24} rx={14} ry={20} fill="#a8683a" />
          <path d="M-9-32C-20-36-32-34-38-46M-20-36L-24-49M-29-38L-40-34M9-32C20-36 32-34 38-46M20-36L24-49M29-38L40-34" stroke="#5b3416" strokeWidth={5} fill="none" strokeLinecap="round" /><path d="M-13-20l-10 3M13-20l10 3" stroke="#8a5227" strokeWidth={7} strokeLinecap="round" /><circle cy={-44} r={7} fill="#e3202f" /><circle cx={-2} cy={-46} r={2} fill="#fff" opacity={0.8} /></g>
      </g>
    </svg></>}>
    <Remark>{done ? texts.compass.near(off) : texts.compass.value(directionOf(turn)[locale])}</Remark>
    <Check onClick={() => { tap(); onDone({ good: off <= 30, quality: off <= 8 ? 1 : 1 - (off - 8) / (off <= 30 ? 34 : 70), picked: { label: `${directionOf(turn)[locale]}, ${texts.compass.near(off)}` } }); }}>{texts.compass.go}</Check>
  </DoorStage>;
}

// ── From the North Pole to a city ─────────────────────────────────────

const HALF = 20015, SPEED = 2300;
export function FlightBoard({ puzzle, onDone, done }: BoardProps<Flight>) {
  const { locale, texts, reduced } = useDoor(), [{ km, way }, setPlace] = useState({ km: 0, way: 1 }), [flying, setFlying] = useState(false), live = useRef({ km: 0, way: 1 }), goal = puzzle.km / HALF;
  useEffect(() => {
    if (!flying || done) return;
    let frame = 0, last = performance.now();
    const step = (now: number) => {
      const state = live.current; state.km += (state.way * SPEED * Math.min(60, now - last)) / 1000; last = now;
      if (state.km > HALF * 0.93) state.way = -1; if (state.km < 0) { state.km = 0; state.way = 1; }
      setPlace({ ...state }); frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [flying, done]);
  const stop = () => { const off = Math.abs(live.current.km - puzzle.km); tap(); setFlying(false); onDone({ good: off <= 900, quality: off <= 250 ? 1 : off <= 900 ? 1 - ((off - 250) / 650) * 0.7 : Math.max(0, 1 - off / 3500), picked: { label: texts.flight.off(formatNumber(Math.round(off / 50) * 50, locale)) } }); };
  // The right half of the Earth: the sleigh flies along its rim, from the top to the bottom.
  const at = (share: number, r: number) => { const a = share * Math.PI; return [70 + Math.sin(a) * r, 200 - Math.cos(a) * r]; };
  const R = 158, [x, y] = at(km / HALF, R + 19), line = (lat: number) => { const h = Math.sin((lat * Math.PI) / 180) * R, w = Math.cos((lat * Math.PI) / 180) * R; return `M${70 - w} ${200 - h}A${w} ${w * 0.16} 0 0 0 ${70 + w} ${200 - h}`; };
  const [gx, gy] = at(goal, R), [hx, hy] = at(goal, R + 40), rim = `M${at(0, R + 4).join(" ")}A${R + 4} ${R + 4} 0 0 1 ${at(1, R + 4).join(" ")}`;
  // Seen from the west, so that the meridian of the city is the right edge of the globe.
  const [lands, setLands] = useState<readonly CountryFeature[]>([]);
  useEffect(() => { let live = true; loadCountries("110m").then((all) => { if (live) setLands(all); }, () => undefined); return () => { live = false; }; }, []);
  const globe = useMemo(() => geoPath(geoOrthographic().rotate([90 - puzzle.to.lng, 0]).scale(158).translate([70, 200]))({ type: "GeometryCollection", geometries: lands.map((shape) => shape.geometry) }) ?? "", [lands, puzzle.to.lng]);
  return <DoorStage night ask={puzzle.ask[locale]} picture={<><Outside />
    <svg viewBox="-60 -8 420 416" className="relative h-full w-full overflow-visible" aria-hidden>
      <circle cx={70} cy={200} r={R + 9} fill="#a9c4ff" opacity={0.22} /><circle cx={70} cy={200} r={R} fill="#2c4fa6" />
      <path d={globe} fill="#e9f0ff" stroke="#8ea3d8" strokeWidth={0.6} />
      <path d={line(66.56)} stroke="#1a2352" strokeWidth={1.4} fill="none" strokeDasharray="4 5" opacity={0.55} /><path d={line(23.44)} stroke="#c8202f" strokeWidth={1.4} fill="none" strokeDasharray="4 5" opacity={0.6} /><path d={line(0)} stroke="#c8202f" strokeWidth={2.6} fill="none" /><path d={line(-23.44)} stroke="#c8202f" strokeWidth={1.4} fill="none" strokeDasharray="4 5" opacity={0.6} />
      <circle cx={70} cy={200} r={R} fill="url(#flight-shade)" /><defs><radialGradient id="flight-shade" cx=".36" cy=".3" r=".78"><stop offset=".45" stopColor="#0c1444" stopOpacity="0" /><stop offset="1" stopColor="#0c1444" stopOpacity=".62" /></radialGradient></defs>
      <path d={rim} stroke="#ffd76a" strokeWidth={2.5} fill="none" strokeDasharray="1 7" strokeLinecap="round" />
      <g fontSize={15} fontWeight={700} fill="#fff" stroke="#0c1444" strokeWidth={4} paintOrder="stroke"><text x={28} y={30} textAnchor="end">{texts.flight.north}</text>{!done && <text x={R + 84} y={205}>{texts.flight.equator}</text>}</g>
      {done && <g><path d={`M${gx} ${gy}L${hx} ${hy}`} stroke="#ffe27a" strokeWidth={3} strokeLinecap="round" /><circle cx={gx} cy={gy} r={7} fill="#ffe27a" stroke="#5a3a00" strokeWidth={2} /><text x={hx + 5} y={hy + 5} fontSize={18} fontWeight={800} fill="#ffe9a0" stroke="#0c1444" strokeWidth={5} paintOrder="stroke">{puzzle.to[locale]}</text></g>}
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((km / HALF) * 180).toFixed(1)}) scale(${way < 0 ? -1 : 1} 1)`}><path d="M18-4C10-8 2-7-4-5" stroke="#ffe9a0" strokeWidth={1.4} fill="none" /><path d="M-30-12c5-1 8 1 8 5h10c3 0 3-7 9-7c4 0 4 3 3 5c-1 6-4 9-9 9h-14c-5 0-8-6-7-12Z" fill="#c81f30" stroke="#fffaf0" strokeWidth={1} /><path d="M-29 5H-4c4 0 5-2 5-4M-22 2v3M-10 2v3" stroke="#f2c14b" strokeWidth={2.4} fill="none" strokeLinecap="round" /><g fill="#a8683a"><ellipse cx={24} cy={-3} rx={9} ry={5} /><path d="M29-5l6-8 5 3-6 7Z" /><path d="M17 0l-5 6M21 1l-2 7M27 1l4 6M31-1l6 4" stroke="#a8683a" strokeWidth={2.4} strokeLinecap="round" /></g><circle cx={40} cy={-9.5} r={2} fill="#ff3d3d" /><path d="M35-13l-2-7M35-13l3-6" stroke="#5b3416" strokeWidth={1.6} strokeLinecap="round" /></g>
    </svg></>}>
    {reduced
      ? <><label className="flex flex-col gap-2 text-[15px] font-semibold text-white">{texts.flight.height}<input type="range" min={0} max={HALF * 0.93} step={50} value={km} disabled={done} onChange={(event) => { live.current.km = Number(event.target.value); setPlace({ ...live.current }); }} className="h-11 w-full accent-amber-300" /></label><Check onClick={stop} disabled={km === 0}>{texts.stop}</Check></>
      : <Check onClick={() => { if (flying) stop(); else { tap(); setFlying(true); } }}>{flying ? texts.stop : texts.start}</Check>}
  </DoorStage>;
}

// ── In the right order: clocks, and the tree ──────────────────────────

export function OrderBoard({ puzzle, onDone, done }: BoardProps<Order>) {
  const { locale, texts } = useDoor(), [row, setRow] = useState<number[]>([]), total = puzzle.items.length;
  const choose = (item: number) => { if (done) return; tap(); setRow(row.includes(item) ? row.filter((other) => other !== item) : [...row, item]); };
  const check = () => { let swapped = 0; row.forEach((item, i) => row.slice(i + 1).forEach((later) => { if (later < item) swapped++; })); const pairs = (total * (total - 1)) / 2; onDone({ good: swapped === 0, quality: swapped === 0 ? 1 : 0.9 - (swapped / pairs) * 1.6 }); };
  const order = done ? puzzle.items.map((_, i) => i) : row, utc = (id: string) => CITIES.find((city) => city.en === id)?.utc ?? 0;
  return <DoorStage night={puzzle.look === "clock"} ask={puzzle.ask[locale]} picture={puzzle.look === "tree" ? <Tree puzzle={puzzle} order={order} done={done} /> : <><Outside />
    <div className="relative grid h-full w-full grid-cols-2 grid-rows-2 place-items-center gap-[1cqmin] p-[2.5cqmin]">{puzzle.shown.map((item) => { const { id, label, note } = puzzle.items[item], hour = (24 - (utc(puzzle.items[0].id) - utc(id)) + 48) % 24, place = order.indexOf(item); return <div key={id} className="relative flex min-h-0 w-full flex-col items-center gap-[1.2cqh] text-center text-white">
      <svg viewBox="0 0 100 100" aria-hidden className="h-[27cqh] max-w-full"><circle cx={50} cy={50} r={47} fill="#8a5a1c" /><circle cx={50} cy={50} r={44} fill="#f2c14b" /><circle cx={50} cy={50} r={37} fill="#fffaf0" />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M50 17v5" stroke="#1a2352" strokeWidth={i % 3 ? 2 : 4} transform={`rotate(${i * 30} 50 50)`} />)}
        {done ? <g stroke="#c8202f" strokeLinecap="round"><path d="M50 50V30" strokeWidth={5} transform={`rotate(${hour * 30} 50 50)`} /><path d="M50 50V22" strokeWidth={3} transform={`rotate(${(hour % 1) * 360} 50 50)`} /><circle cx={50} cy={50} r={3} fill="#c8202f" /></g> : <text x={50} y={63} textAnchor="middle" fontSize={36} fontWeight={800} fill="#c8202f" style={{ fontFamily: "var(--font-display), system-ui" }}>?</text>}</svg>
      <p className="rounded-xl bg-[#1a2352]/85 px-2.5 py-0.5 text-[clamp(.86rem,4.4cqmin,1.15rem)] font-bold leading-tight">{label[locale]}{done && <span className="block text-[13px] font-semibold text-amber-100">{note[locale]}</span>}</p>
      {place >= 0 && <span className="absolute left-[16%] top-0 grid h-8 w-8 place-items-center rounded-full bg-[#c8202f] font-display text-lg font-bold text-white ring-2 ring-white">{place + 1}</span>}
    </div>; })}</div></>}>
    <div className={cn("grid gap-2", total > 4 ? "grid-cols-2 [&>:last-child]:col-span-2" : "grid-cols-2")}>{puzzle.shown.map((item) => { const { id, label, cca3 } = puzzle.items[item], place = row.indexOf(item); return <button key={id} type="button" aria-pressed={place >= 0} onClick={() => choose(item)} className={cn(tileClass("open", true), "min-h-13", place >= 0 && "border-amber-300 bg-amber-300/20")}><span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-base font-bold", place >= 0 ? "bg-amber-300 text-amber-950" : "border-2 border-dashed border-white/40")}>{place >= 0 ? place + 1 : ""}</span>{puzzle.look === "tree" && cca3 && <Flag cca3={cca3} className="w-7 shrink-0 rounded-[3px]" />}<span className="min-w-0 flex-1 hyphens-auto break-words">{label[locale]}</span></button>; })}</div>
    <Check onClick={check} disabled={row.length < total}>{texts.check}</Check>
  </DoorStage>;
}

/** Five baubles from the top of the tree to its lowest branch. */
const HOOKS = [[200, 92], [166, 146], [240, 178], [142, 226], [262, 256]];
function Tree({ puzzle, order, done }: { puzzle: Order; order: number[]; done: boolean }) {
  const { locale } = useDoor();
  return <div className="relative h-full w-full"><svg viewBox="0 0 400 330" preserveAspectRatio="xMidYMax meet" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
    <path d="M170 296h60l-7 34h-46Z" fill="#a3202c" /><path d="M188 276h24v24h-24Z" fill="#5a3417" />
    <path d="M200 22C214 58 238 82 262 102C250 108 240 108 232 106C250 140 276 164 300 182C286 190 274 190 262 188C280 222 306 246 334 266C300 290 100 290 66 266C94 246 120 222 138 188C126 190 114 190 100 182C124 164 150 140 168 106C160 108 150 108 138 102C162 82 186 58 200 22Z" fill="#1a6b43" /><path d="M200 22C214 58 238 82 262 102C250 108 240 108 232 106C250 140 276 164 300 182C286 190 274 190 262 188C280 222 306 246 334 266C310 280 270 284 230 285C262 210 240 90 200 22Z" fill="#0f4f30" opacity={0.6} />
    <path d="M150 112c30 16 70 16 100-1M118 190c50 22 116 22 164-1M84 262c70 22 160 22 232 0" stroke="#ffd76a" strokeWidth={3} fill="none" strokeDasharray="1 9" strokeLinecap="round" />
    <path d="M200 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2Z" fill="#ffe27a" stroke="#d98a14" strokeWidth={2} strokeLinejoin="round" />
    {HOOKS.map(([x, y], i) => { const item = order[i]; return <g key={i} transform={`translate(${x} ${y})`}>{item === undefined ? <><circle r={19} fill="rgb(255 255 255 / .12)" stroke="#fff3c4" strokeWidth={2} strokeDasharray="4 5" /><text y={7} textAnchor="middle" fontSize={19} fontWeight={800} fill="#fff3c4">{i + 1}</text></> : <Bauble code={puzzle.items[item].cca3!} i={i} />}
      {done && item !== undefined && <foreignObject x={i % 2 ? -176 : 26} y={-22} width={150} height={48}><div className={cn("flex h-12 items-center", i % 2 && "justify-end")}><p className={cn("rounded-lg bg-[#fffaf0]/95 px-2 py-0.5 text-[16.5px] font-bold leading-[1.12] text-[#3a2412] shadow", i % 2 && "text-right")}>{puzzle.items[item].label[locale]}<span className="block whitespace-nowrap font-semibold">{puzzle.items[item].note[locale]}</span></p></div></foreignObject>}</g>; })}
  </svg>
  </div>;
}
function Bauble({ code, i }: { code: string; i: number }) {
  return <g className="tile-pop"><rect x={-4} y={-28} width={8} height={7} rx={1.5} fill="#f2c14b" /><foreignObject x={-22} y={-22} width={44} height={44}><div className="relative h-11 w-11 overflow-hidden rounded-full ring-2 ring-[#ffe9a0]"><Flag cca3={code} className="absolute inset-0 h-full w-full rounded-none [&>img]:object-cover" style={{ aspectRatio: "1" }} /><span className="absolute inset-0" style={{ background: "radial-gradient(circle at 32% 26%, rgb(255 255 255 / .75) 0 6%, transparent 28%), radial-gradient(circle, transparent 55%, rgb(20 8 30 / .5))" }} /></div></foreignObject><circle cx={-19} cy={15} r={8} fill="#1a2352" stroke="#fff" strokeWidth={1.5} /><text x={-19} y={19} textAnchor="middle" fontSize={11} fontWeight={800} fill="#fff">{i + 1}</text></g>;
}

// ── Three times: which one is further north? ──────────────────────────

export function NorthBoard({ puzzle, onDone, done }: BoardProps<North>) {
  const { locale, texts } = useDoor(), [picks, setPicks] = useState<(0 | 1)[]>([]), [seen, setSeen] = useState(0), round = Math.min(seen, puzzle.pairs.length - 1), pair = puzzle.pairs[round], pick = picks[round], answered = pick !== undefined || done;
  const choose = (side: 0 | 1) => {
    if (answered) return;
    tap();
    const all = [...picks, side]; setPicks(all);
    if (all.length === puzzle.pairs.length) { const right = all.filter((choice, i) => choice === puzzle.pairs[i].right).length; onDone({ good: right >= 2, quality: right / 3, picked: { label: `${right}/3` } }); }
  };
  const degrees = (lat: number) => `${formatNumber(Math.abs(Math.round(lat)), locale)}° ${lat >= 0 ? "N" : "S"}`;
  const low = Math.min(...pair.cities.map((city) => city.lat)), high = Math.max(...pair.cities.map((city) => city.lat)), place = (lat: number) => 24 + ((high - lat) / Math.max(1, high - low)) * 34;
  return <DoorStage night ask={<>{puzzle.ask[locale]}<span className="mt-1 block text-[15px] font-semibold text-amber-100">{texts.north.which(round + 1)}</span></>} picture={<div className="absolute inset-0"><Outside />
    <svg viewBox="0 0 60 120" aria-hidden className="absolute left-1/2 top-[3cqh] h-[34cqh] -translate-x-1/2"><path d="M30 4L48 38H36V74H24V38H12Z" fill="#ffd76a" stroke="#8a5a00" strokeWidth={3} strokeLinejoin="round" /><text x={30} y={112} textAnchor="middle" fontSize={34} fontWeight={800} fill="#ffd76a" style={{ fontFamily: "var(--font-display), system-ui" }}>N</text></svg>
    {pair.cities.map((city, side) => { const right = answered && side === pair.right; return <div key={city.en} className="absolute flex w-[46%] flex-col items-center text-center transition-[top] duration-700 motion-reduce:transition-none" style={{ [side ? "right" : "left"]: "2.5%", top: answered ? `${place(city.lat)}%` : "42%" }}>
      <span className={cn("grid h-[clamp(40px,15cqmin,72px)] w-[clamp(40px,15cqmin,72px)] place-items-center rounded-full border-4", right ? "border-white bg-success" : "border-white/70 bg-[#2a3377]")}><MapPin className="h-1/2 w-1/2 text-white" aria-hidden /></span>
      <span className="mt-1.5 text-balance rounded-xl bg-[#1a2352]/85 px-3 py-0.5 font-display text-[clamp(1.05rem,6cqmin,1.7rem)] font-bold leading-tight text-white">{city[locale]}{answered && <span className="block font-sans text-[15px] tabular-nums text-amber-100">{degrees(city.lat)}</span>}</span></div>; })}
  </div>}>
    <div className="grid grid-cols-2 gap-2">{pair.cities.map((city, side) => <button key={city.en} type="button" disabled={answered} onClick={() => choose(side as 0 | 1)} className={cn(tileClass(answered ? (side === pair.right ? "right" : pick === side ? "wrong" : "rest") : "open", true), "justify-center text-center")}>{city[locale]}</button>)}</div>
    <div className={cn("grid", (!answered || seen >= puzzle.pairs.length - 1) && "invisible")}><Check onClick={() => { tap(); setSeen(seen + 1); }}>{locale === "de" ? "Weiter" : "Next"}</Check></div>
  </DoorStage>;
}

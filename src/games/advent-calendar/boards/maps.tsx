"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getCountryByCca3, getCountryByCcn3 } from "@/data/countries";
import { countryName } from "@/data/countries";
import { cn, formatNumber } from "@/lib/utils";
import { kmBetween, nameOf, type Parcel, type Route, type Stars } from "../puzzles";
import { BORDER, Check, DoorStage, Flag, LAND, MAP_W, MapWait, Quiet, Remark, shapeOf, tap, useDoor, useMapView, useShapes, type BoardProps, type MapView } from "./kit";

/** The map in the window. `overflow` stays visible, so that it fills windows of every shape. */
function NightMap({ view, children, paint, svgRef, ...rest }: { view: MapView; children?: React.ReactNode; paint?: (id: string) => string; svgRef?: React.Ref<SVGSVGElement> } & React.SVGProps<SVGSVGElement>) {
  return <svg ref={svgRef} viewBox={`0 0 ${MAP_W} ${view.height.toFixed(1)}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full overflow-visible" {...rest}>
    <g transform="translate(0 2.5)" fill="#1a2358" opacity={0.6}>{view.lands.map((land) => <path key={land.id} d={land.d} />)}</g>
    {view.lands.map((land) => <path key={land.id} d={land.d} fill={paint?.(land.id) ?? LAND} stroke={BORDER} strokeWidth={0.8} strokeLinejoin="round" />)}
    {children}
  </svg>;
}
/** Where a click landed, in units of the drawing. */
function spot(svg: SVGSVGElement, event: { clientX: number; clientY: number }) {
  const matrix = svg.getScreenCTM(); if (!matrix) return null;
  const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return { x: at.x, y: at.y, unit: matrix.a };
}
const STAR = "M0-9L2.6-3L9-2.5L4.2 1.8L5.7 8.2L0 4.8L-5.7 8.2L-4.2 1.8L-9-2.5L-2.6-3Z";
function Name({ x, y, children, tone = "#fff", below = false }: { x: number; y: number; children: string; tone?: string; below?: boolean }) {
  const end = x > MAP_W * 0.72, start = x < MAP_W * 0.28;
  return <text x={x + (end ? 6 : start ? -6 : 0)} y={y > 34 && !below ? y - 15 : y + 28} textAnchor={end ? "end" : start ? "start" : "middle"} fontSize={15} fontWeight={800} fill={tone} stroke="#0c1444" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round">{children}</text>;
}

/** Which of the stars is above the city? */
export function StarsBoard({ puzzle, onDone, done }: BoardProps<Stars>) {
  const { locale, texts, reduced } = useDoor(), { all, failed, retry, shapes } = useShapes(), view = useMapView(puzzle.frame, all), [picked, setPicked] = useState<number | null>(null), svg = useRef<SVGSVGElement>(null);
  const spots = useMemo(() => puzzle.cities.map((city) => view.projection([city.lng, city.lat])!), [puzzle, view]);
  const pick = (i: number) => { if (done || picked !== null) return; tap(); setPicked(i); onDone({ good: i === puzzle.target, quality: 1, picked: { label: puzzle.cities[i][locale] } }); };
  // A tap next to a star means the nearest one.
  const near = (event: React.MouseEvent) => { const at = svg.current && spot(svg.current, event); if (!at) return; const best = spots.map(([x, y], i) => ({ i, far: Math.hypot(x - at.x, y - at.y) * at.unit })).sort((a, b) => a.far - b.far)[0]; if (best.far < 44) pick(best.i); };
  return <DoorStage night ask={puzzle.ask[locale]} picture={!shapes ? <MapWait failed={failed} retry={retry} /> : <NightMap view={view} svgRef={svg} onClick={near} role="group" aria-label={puzzle.ask[locale]}>
    {puzzle.cities.map((city, i) => {
      const [x, y] = spots[i], right = done && i === puzzle.target, wrong = done && i === picked && !right;
      return <g key={city.en} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} role="button" tabIndex={done ? -1 : 0} aria-label={done ? city[locale] : texts.stars(i + 1)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(i); } }} className={cn("cursor-pointer outline-none [&:focus-visible>.ring]:opacity-100", done && "cursor-default")}>
        <circle className="ring opacity-0" r={16} fill="none" stroke="#fff" strokeWidth={2} />
        <circle r={right ? 24 : 17} fill={right ? "#ffe27a" : "#fff3c4"} opacity={right ? 0.45 : 0.32}>{!reduced && !done && <animate attributeName="r" values="14;20;14" dur={`${2.4 + (i % 4) * 0.5}s`} repeatCount="indefinite" />}</circle>
        <path d={STAR} transform={right ? "scale(1.7)" : "scale(1.3)"} fill={wrong ? "#ff8d7a" : right ? "#ffe27a" : "#fff8dc"} stroke={wrong ? "#7a1a12" : "#9a6a12"} strokeWidth={0.9} strokeLinejoin="round" />
        {wrong && <path d="M-3.5-3.500L3.5 3.500M3.5-3.500L-3.5 3.5" stroke="#7a1a12" strokeWidth={2.2} strokeLinecap="round" />}
      </g>;
    })}
    {done && [...new Set([puzzle.target, ...(picked === null ? [] : [picked])])].map((i) => <Name key={i} x={spots[i][0]} y={spots[i][1]} tone={i === puzzle.target ? "#ffe9a0" : "#ffc2b6"}>{puzzle.cities[i][locale]}</Name>)}
  </NightMap>} />;
}

/** From country to country over as few borders as possible. */
export function RouteBoard({ puzzle, onDone, done }: BoardProps<Route>) {
  const { locale, texts } = useDoor(), { all, failed, retry, shapes } = useShapes(), view = useMapView(puzzle.frame, all), [way, setWay] = useState([puzzle.start]), [note, setNote] = useState(""), svg = useRef<SVGSVGElement>(null);
  const idOf = (cca3: string) => { const shape = shapes && shapeOf(shapes, cca3); return shape ? String(shape.id) : ""; };
  const middle = useMemo(() => {
    const cache = new Map<string, [number, number]>();
    return (cca3: string) => {
      if (!cache.has(cca3)) { const { latlng } = getCountryByCca3(cca3)!; cache.set(cca3, view.projection([latlng![1], latlng![0]])!); }
      return cache.get(cca3)!;
    };
  }, [view]);
  const here = way.at(-1)!, next = getCountryByCca3(here)!.borders.filter((code) => getCountryByCca3(code));
  const go = (cca3: string) => {
    if (done || cca3 === here) return;
    if (way.length > 1 && cca3 === way.at(-2)) { tap(); setNote(""); setWay(way.slice(0, -1)); return; }
    if (!next.includes(cca3)) { setNote(texts.route.notNext(nameOf(cca3)[locale])); return; }
    const path = [...way, cca3];
    tap(); setNote(""); setWay(path);
    if (cca3 !== puzzle.goal) return;
    const extra = path.length - 1 - puzzle.steps;
    onDone({ good: extra <= 1, quality: extra <= 0 ? 1 : extra === 1 ? 0.45 : 0.2, picked: { label: texts.route.borders(path.length - 1) } });
  };
  const tapped = (id: string) => { const country = getCountryByCcn3(id.padStart(3, "0")) ?? getCountryByCcn3(id); if (country) go(country.cca3); };
  const ids = new Set(way.map(idOf)), goal = idOf(puzzle.goal), shown = done ? puzzle.path : null;
  const line = (codes: string[]) => `M${codes.map((code) => middle(code).map((n) => n.toFixed(1)).join(" ")).join("L")}`;
  return <DoorStage night ask={<><span className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-lg lg:text-xl"><Flag cca3={puzzle.start} className="w-8 rounded-[4px]" />{nameOf(puzzle.start)[locale]}<span aria-hidden className="text-amber-200">→</span><span className="sr-only">{texts.route.to}</span><Flag cca3={puzzle.goal} className="w-8 rounded-[4px]" />{nameOf(puzzle.goal)[locale]}</span>{puzzle.ask[locale]}</>}
    picture={!shapes ? <MapWait failed={failed} retry={retry} /> : <NightMap view={view} svgRef={svg} aria-hidden onClick={(event) => { const id = (event.target as Element).getAttribute("data-land"); if (id) tapped(id); }} paint={(id) => (ids.has(id) ? "#f4c95d" : id === goal ? "#e8685c" : LAND)}>
      <g fill="transparent">{view.lands.map((land) => <path key={land.id} d={land.d} data-land={land.id} className={done ? undefined : "cursor-pointer hover:fill-white/25"} />)}</g>
      <g pointerEvents="none">
        {shown && <path d={line(shown)} fill="none" stroke="#7dffb0" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 9" />}
        {way.length > 1 && <path d={line(way)} fill="none" stroke="#7a2413" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />}
        <g transform={`translate(${middle(puzzle.goal).join(" ")})`}><circle r={9} fill="#fffaf0" stroke="#7a1a12" strokeWidth={2} /><path d="M-4.5 0L0-4.500L4.5 0V4.500H-4.500Z" fill="#c8202f" /></g>
        <g transform={`translate(${middle(here).join(" ")})`}><circle r={11} fill="#c8202f" stroke="#fffaf0" strokeWidth={2.5} /><path d="M-6-2.500c2-1 3 .5 3 2h4c1-3 2-4 4-4c1.5 0 1.5 1.5 1 2.500c-.5 2-2 3.5-4 3.500h-5c-2 0-3-2-3-4ZM-5 4h9" fill="#fffaf0" stroke="#fffaf0" strokeWidth={1} strokeLinejoin="round" /></g>
      </g>
    </NightMap>}>
    <Remark>{note || <>{nameOf(here)[locale]}, {texts.route.borders(way.length - 1)}</>}</Remark>
    {/* The same choices as buttons, for keys, screen readers and small countries. */}
    <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">{next.map((code) => <button key={code} type="button" data-code={code} onClick={() => go(code)} className="flex min-h-11 items-center gap-1.5 rounded-full bg-white/12 px-3 text-sm font-semibold text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"><Flag cca3={code} className="w-6 rounded-[3px]" />{countryName(getCountryByCca3(code)!, locale)}</button>)}</div>
    <div className="flex justify-between gap-2"><Quiet onClick={() => onDone({ good: false, quality: 0 })}>{texts.giveUp}</Quiet><Quiet disabled={way.length < 2} onClick={() => { tap(); setNote(""); setWay(way.slice(0, -1)); }}>{texts.undo}</Quiet></div>
  </DoorStage>;
}

/** Put the crosshair on a city and let the parcel go. */
export function ParcelBoard({ puzzle, onDone, done }: BoardProps<Parcel>) {
  const { locale, texts, reduced } = useDoor(), { all, failed, retry, shapes } = useShapes(), view = useMapView(puzzle.frame, all), svg = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), [km, setKm] = useState(0), center = { x: MAP_W / 2, y: view.height / 2 }, goal = view.projection([puzzle.city.lng, puzzle.city.lat])!;
  const drop = () => {
    if (done) return;
    if (!at) { setAt(center); return; }
    const [lng, lat] = view.projection.invert!([at.x, at.y])!, off = kmBetween({ lat, lng }, puzzle.city);
    tap(); setKm(off);
    onDone({ good: off <= puzzle.reach, quality: Math.max(0, 1 - off / (puzzle.reach * (off <= puzzle.reach ? 1.3 : 4))), picked: { label: texts.parcel.off(formatNumber(Math.round(off / 10) * 10, locale)) } });
  };
  useEffect(() => { if (shapes) svg.current?.focus({ preventScroll: true }); }, [shapes]);
  const keys = (event: React.KeyboardEvent) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (way && !done) { event.preventDefault(); const from = at ?? center, step = event.shiftKey ? 24 : 7; setAt({ x: Math.min(MAP_W, Math.max(0, from.x + way[0] * step)), y: Math.min(view.height, Math.max(0, from.y + way[1] * step)) }); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); drop(); }
  };
  return <DoorStage night ask={puzzle.ask[locale]} picture={!shapes ? <MapWait failed={failed} retry={retry} /> : <NightMap view={view} svgRef={svg} tabIndex={0} role="application" aria-label={texts.parcel.target} onKeyDown={keys} onPointerDown={(event) => { if (done) return; const hit = svg.current && spot(svg.current, event); if (hit) setAt({ x: hit.x, y: hit.y }); }} onPointerMove={(event) => { if (done || !(event.buttons & 1)) return; const hit = svg.current && spot(svg.current, event); if (hit) setAt({ x: hit.x, y: hit.y }); }} style={{ touchAction: "none", outline: "none", cursor: done ? "default" : "crosshair" }}>
    {done && at && <path d={`M${at.x} ${at.y}L${goal[0]} ${goal[1]}`} stroke="#ffe9a0" strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />}
    {done && <><circle cx={goal[0]} cy={goal[1]} r={15} fill="#ffe27a" opacity={0.35} /><path d={STAR} transform={`translate(${goal[0]} ${goal[1]})`} fill="#ffe27a" stroke="#9a6a12" strokeWidth={1} /><Name x={goal[0]} y={goal[1]} tone="#ffe9a0" below={goal[1] < view.height - 40}>{puzzle.city[locale]}</Name></>}
    {at && !done && <g transform={`translate(${at.x} ${at.y})`} fill="none" strokeLinecap="round"><g stroke="#0c1444" strokeWidth={5}><circle r={13} /><path d="M0-22V-7M0 7V22M-22 0H-7M7 0H22" /></g><g stroke="#ffd76a" strokeWidth={2.5}><circle r={13} /><path d="M0-22V-7M0 7V22M-22 0H-7M7 0H22" /></g></g>}
    {at && <g transform={`translate(${at.x} ${at.y})`} style={{ opacity: done ? 1 : 0 }}><g style={{ transform: done ? "translateY(0)" : "translateY(-150px)", transition: reduced ? "none" : "transform 1.1s cubic-bezier(.3,.1,.4,1)" }}><path d="M-13-26C-13-37-7-42 0-42S13-37 13-26C10-29 7-29 4.5-26C2-29-2-29-4.5-26C-7-29-10-29-13-26Z" fill="#e8434d" stroke="#fffaf0" strokeWidth={1.2} /><path d="M-13-26L-5-11M-4.5-26L-2-11M4.5-26L2-11M13-26L5-11" stroke="#fffaf0" strokeWidth={0.9} /><rect x={-7} y={-12} width={14} height={11} rx={1.5} fill="#1c7a4d" stroke="#fffaf0" strokeWidth={1} /><path d="M0-12V-1M-7-7H7" stroke="#ffd76a" strokeWidth={2} /></g></g>}
  </NightMap>}>
    <Remark>{done ? texts.parcel.off(formatNumber(Math.round(km / 10) * 10, locale)) : texts.parcel.tap}</Remark>
    <Check onClick={drop} disabled={!at}>{texts.drop}</Check>
  </DoorStage>;
}

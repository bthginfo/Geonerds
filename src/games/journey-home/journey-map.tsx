"use client";

import { memo, useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Traveller } from "./figures";
import { Lantern } from "./lantern";
import { STATIONS, type StationId } from "./network";
import { PAPER, paintMap } from "./painter";
import styles from "./scene.module.css";
import { TEXTS } from "./texts";
import { CARS } from "./train";
import { fitMap, freeCorner, type MapView, nameSpot, pickStation, spot } from "./view";
import { ComparedWays, DrivenWay, OrderSigns, PlannedWay, type Compared } from "./ways";

export interface MapScene {
  /** Stations whose names are shown. */
  names: ReadonlySet<StationId>;
  /** Homes where somebody is still waited for, as far as the player may see them. */
  waiting: readonly StationId[];
  /** Homes reached during the run, and those reached too late. */
  home: readonly StationId[];
  late: ReadonlySet<StationId>;
  /** Darkness, 0 to 1. */
  dusk: number;
  driven: readonly StationId[];
  planned: readonly StationId[];
  /** `planned` is only a thought so far. */
  thought: boolean;
  target: StationId | null;
  compared: Compared | null;
  welcome: { id: StationId; look: number; good: boolean } | null;
  /** All of China celebrates; the lights go on from this city outwards. */
  feast: StationId | null;
}

const Names = memo(function Names({ view, names, locale, still }: { view: MapView; names: ReadonlySet<StationId>; locale: Locale; still: boolean }) {
  return (
    <g fontFamily="var(--font-display)" fontWeight={600} fontSize={12 * view.ui} textAnchor="middle" fill={PAPER.ink} stroke={PAPER.cream} strokeWidth={3.6 * view.ui} strokeLinejoin="round" paintOrder="stroke">
      {STATIONS.filter(({ id }) => names.has(id)).map(({ id, name }) => { const [x, y] = nameSpot(view, id); return <text key={id} x={x} y={y + 4.2 * view.ui} className={still ? undefined : styles.name}>{name[locale]}</text>; })}
    </g>
  );
});

/** A finger that rests this long on a city wants to look, not to go. A mouse sees the way while it hovers. */
const LOOK = 450;

/**
 * The map with everything that happens on it. The paper cut is a canvas painted
 * once; ways, lanterns and names lie over it; the train is moved from outside.
 */
export function JourneyMap({ scene, locale, playing, still, focusable, labelOf, onView, onAim, onGo, trainRef, buttonsRef, children }: {
  scene: MapScene;
  locale: Locale;
  playing: boolean;
  /** No movement, for people who asked for that. */
  still: boolean;
  /** The station the Tab key comes to. */
  focusable: StationId;
  labelOf: (id: StationId) => string;
  onView: (view: MapView) => void;
  /** Points at a station without going there; `looked` when a finger has let go again and only wanted to look. */
  onAim: (id: StationId | null, looked?: boolean) => void;
  onGo: (id: StationId) => void;
  trainRef: React.RefObject<HTMLDivElement | null>;
  buttonsRef: React.RefObject<Map<StationId, HTMLButtonElement>>;
  children?: React.ReactNode;
}) {
  const x = TEXTS[locale], frame = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), pressed = useRef<{ pointer: number; since: number; seen: StationId | null } | null>(null);
  const [view, setView] = useState<MapView | null>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width > 40 && height > 40) setView((old) => (old && old.width === width && old.height === height ? old : fitMap(width, height)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!view || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    ctx.canvas.width = Math.round(view.width * ratio);
    ctx.canvas.height = Math.round(view.height * ratio);
    paintMap(ctx, view, ratio);
  }, [view]);
  useEffect(() => { if (view) onView(view); }, [view, onView]);

  const pick = (event: React.PointerEvent) => {
    const box = frame.current?.getBoundingClientRect();
    return view && box ? pickStation(view, event.clientX - box.left, event.clientY - box.top) : null;
  };
  return (
    <div
      ref={frame} role="group" aria-label={x.map} className={cn(styles.map, playing && "cursor-pointer")}
      onPointerDown={(event) => {
        if (!playing || event.button > 0 || pressed.current) return;
        pressed.current = { pointer: event.pointerId, since: event.timeStamp, seen: scene.thought ? scene.target : null };
        event.currentTarget.setPointerCapture(event.pointerId);
        onAim(pick(event));
      }}
      onPointerMove={(event) => { if (playing && (event.pointerType === "mouse" || pressed.current?.pointer === event.pointerId)) onAim(pick(event)); }}
      onPointerUp={(event) => {
        if (pressed.current?.pointer !== event.pointerId) return;
        const id = playing ? pick(event) : null, { since, seen } = pressed.current;
        // The second press on a city goes there however long it takes: some fingers are never quick.
        const looked = event.pointerType !== "mouse" && event.timeStamp - since > LOOK && id !== seen;
        pressed.current = null;
        onAim(looked ? id : null, looked);
        if (id && !looked) onGo(id);
      }}
      onPointerCancel={() => { pressed.current = null; onAim(null); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !pressed.current) onAim(null); }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      <div aria-hidden className={cn(styles.dusk, "pointer-events-none absolute inset-0")} style={{ opacity: scene.dusk }} />
      {view && (
        <>
          <Overlay view={view} scene={scene} still={still} />
          <div ref={trainRef} aria-hidden className={cn("pointer-events-none absolute inset-0 transition-opacity duration-300 motion-reduce:transition-none", scene.compared && "opacity-0")}>
            {Array.from({ length: CARS }, (_, i) => <span key={`shadow-${i}`} data-shadow className="absolute left-0 top-0 block rounded-[40%] bg-black/40 will-change-transform" />)}
            {Array.from({ length: CARS }, (_, i) => <span key={`car-${i}`} data-car className="absolute left-0 top-0 block will-change-transform"><Carriage first={i === 0} last={i === CARS - 1} /></span>)}
          </div>
          <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full"><Names view={view} names={scene.names} locale={locale} still={still} />{scene.compared && <OrderSigns view={view} order={scene.compared.order} />}</svg>
          {scene.welcome && !scene.compared && <Welcome key={scene.welcome.id} view={view} still={still} {...scene.welcome} />}
          {STATIONS.map(({ id }) => {
            const [left, top] = spot(view, id);
            return (
              <button
                key={id} type="button" tabIndex={playing && id === focusable ? 0 : -1} disabled={!playing} aria-label={labelOf(id)}
                ref={(element) => { const all = buttonsRef.current; if (element) all.set(id, element); else all.delete(id); }}
                onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) onAim(id); }} onBlur={() => onAim(null)}
                onClick={() => onGo(id)}
                className="pointer-events-none absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-[#fffaf0]"
                style={{ left, top }}
              />
            );
          })}
        </>
      )}
      {children}
      <span className={cn("pointer-events-none absolute bottom-1.5 left-2 text-xs leading-none text-[#e9cfae]/80", scene.compared && "portrait:invisible")}>{x.credit}</span>
    </div>
  );
}

function Overlay({ view, scene, still }: { view: MapView; scene: MapScene; still: boolean }) {
  const { ui } = view, { waiting, home, late, compared, planned, target, feast, dusk } = scene, size = 0.95 * ui;
  const from = feast ? spot(view, feast) : null, lit = feast ? STATIONS.map((station) => station.id) : home;
  const lantern = (id: StationId, on: boolean) => {
    const [x, y] = spot(view, id), [right, down] = freeCorner(view, id), delay = from && !home.includes(id) ? `${Math.round(Math.hypot(x - from[0], y - from[1]) * (2.6 / ui) + 350)}ms` : undefined;
    return (
      <g key={id} transform={`translate(${x} ${y})`}>
        <g className={still ? undefined : on ? styles.lighting : styles.waiting} style={{ animationDelay: delay }}>
          {on && <circle r={25 * ui} fill="url(#journey-glow)" />}
          <g transform={`translate(${-12 * size} ${-14.5 * size}) scale(${size})`}>
            <Lantern lit={on} />
            {on && late.has(id) && !compared?.order.includes(id) && <g transform={`translate(${12 + right * 9.5} ${14.5 + down * 9})`}><circle r="5.4" fill={PAPER.light} stroke={PAPER.deep} strokeWidth="1.2" /><path d="M0-2.8V0l2 1.4" fill="none" stroke={PAPER.ink} strokeWidth="1.3" strokeLinecap="round" /></g>}
          </g>
        </g>
      </g>
    );
  };
  const ring = target && !compared ? spot(view, target) : null;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs><radialGradient id="journey-glow"><stop offset="0" stopColor="#ffb648" stopOpacity={0.45 + dusk * 0.4} /><stop offset=".45" stopColor="#ff9a3c" stopOpacity={0.18 + dusk * 0.26} /><stop offset="1" stopColor="#ff8a30" stopOpacity="0" /></radialGradient></defs>
      {!compared && <DrivenWay view={view} stations={scene.driven} />}
      {!compared && planned.length > 1 && <PlannedWay view={view} stations={planned} thought={scene.thought && !still} />}
      {compared && <ComparedWays view={view} ways={compared} still={still} />}
      {ring && <><circle cx={ring[0]} cy={ring[1]} r={15.5 * ui} stroke={PAPER.deep} strokeWidth={6 * ui} /><circle cx={ring[0]} cy={ring[1]} r={15.5 * ui} stroke="#fffaf0" strokeWidth={3 * ui} /></>}
      {waiting.map((id) => lantern(id, false))}
      {lit.map((id) => lantern(id, true))}
    </svg>
  );
}

/** Bits of red and gold paper, as from a firecracker. */
const BITS = Array.from({ length: 14 }, (_, i) => { const turn = (i / 14) * Math.PI * 2 + (i % 3) * 0.2, far = 30 + ((i * 7) % 5) * 6; return { x: Math.cos(turn) * far, y: Math.sin(turn) * far - 8, turn: (i * 77) % 360, color: ["#ffd564", "#ff8c5a", PAPER.light][i % 3] }; });

/** Somebody has got off and waves: above the lantern, or beside it if the name of the city or the edge of the map is in the way. */
function Welcome({ view, id, look, good, still }: { view: MapView; id: StationId; look: number; good: boolean; still: boolean }) {
  const [x, y] = spot(view, id), [nameX, nameY] = nameSpot(view, id), { ui } = view, high = 58 * ui, above = y - 9 * ui;
  const beside = above < high + 4 || (nameY < y - 7 * ui && Math.abs(nameX - x) < 44 * ui), right = nameX <= x && x < view.width - 70 * ui;
  return (
    <span aria-hidden className="pointer-events-none">
      {good && !still && BITS.map((bit, i) => <i key={i} className={cn("absolute block", styles.bit)} style={{ left: x, top: y, width: 4.5 * ui, height: 7 * ui, background: bit.color, "--x": `${bit.x * ui}px`, "--y": `${bit.y * ui}px`, "--turn": `${bit.turn}deg` } as React.CSSProperties} />)}
      <span className={cn("absolute", styles.welcome)} style={{ left: beside ? x + (right ? 33 : -33) * ui : x, top: beside ? Math.max(high + 4, y + 16 * ui) : above, width: high * 0.75, height: high }}><Traveller look={look} armClass={styles.arm} /></span>
    </span>
  );
}

/** One carriage of the high-speed train, seen from above, driving to the right. */
function Carriage({ first, last }: { first: boolean; last: boolean }) {
  const body = first ? "M1.2 1h12.3C20 1 24 4 24 8s-4 7-10.5 7H1.2Q.5 15 .5 14V2Q.5 1 1.2 1z" : last ? "M22.8 1H10.5C4 1 0 4 0 8s4 7 10.5 7h12.3q.7 0 .7-1V2q0-1-.7-1z" : "M1.2 1h21.6q.7 0 .7 1v12q0 1-.7 1H1.2q-.7 0-.7-1V2q0-1 .7-1z";
  return (
    <svg viewBox="0 0 24 16" className="block h-full w-full overflow-visible" aria-hidden>
      <path d={body} fill="#fffdf7" stroke={PAPER.deep} strokeWidth="1.6" />
      {first && <path d="M16.5 3.8C19.6 4.5 21 6 21 8s-1.4 3.5-4.5 4.2c.9-2.6.9-5.8 0-8.4z" fill="#2c3550" />}
      {last && <path d="M7.5 3.8C4.4 4.5 3 6 3 8s1.4 3.5 4.5 4.2c-.9-2.6-.9-5.8 0-8.4z" fill="#2c3550" />}
      <path d={first ? "M2.5 3.7h11M2.5 12.3h11" : last ? "M10.5 3.7h11M10.5 12.3h11" : "M2.5 3.7h19M2.5 12.3h19"} stroke="#c23b2a" strokeWidth="1.5" />
      <path d={first ? "M4 8h9" : last ? "M11 8h9" : "M4 8h16"} stroke="#d9d2c2" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

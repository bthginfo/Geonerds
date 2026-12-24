"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { useReducedMotion } from "framer-motion";
import { useT } from "@/i18n/I18nProvider";
import { clamp } from "@/lib/utils";
import { HOME_BORDER, LAND_TONES, MAP_ROOM, NEAR_LAND } from "./country-map";
import type { LngLat } from "./logic";
import { buildMapPaths, type MapFeature } from "./map-paths";
import type { CountryFrame } from "./projection";
import { pointInPolygon } from "./regions";
import { placeLabels, type LabelWish } from "./labels";
import { drawingValid, ringsKm, shapeIoU, withMidpoints, type CityShape, type Px } from "./shapes";
import { bleedFor, focusView, HOME, type Size } from "./view";

export interface DrawResult {
  iou: number;
  drawn: LngLat[];
}

/**
 * Step 2 of "Draw the city" (mount it with a key per round so each starts
 * empty): a sheet around the city with coastlines, borders, distance rings and
 * nearby towns for orientation, but no hint of the urban area. Freehand with
 * pointer or touch; with the keyboard, arrows move a cursor and Space adds a corner.
 */
export function DrawPad({ features, ccn3, centre, frameKm, shape, towns, result, onReady, label, cover = null, action }: {
  features: readonly MapFeature[];
  ccn3: string;
  centre: LngLat;
  frameKm: number;
  shape: CityShape;
  /** Other places of the country; those on the sheet are named. */
  towns: readonly { name: string; at: LngLat }[];
  /** After Done: the drawing and the true area are shown together. */
  result: DrawResult | null;
  /** Reports the current drawing (null while it is not a closed, usable shape). */
  onReady: (draft: DrawResult | null) => void;
  label: string;
  /** Size of the answer bar over the lower left corner. */
  cover?: Size | null;
  /** Sits at the lower edge. */
  action?: React.ReactNode;
}) {
  const { t } = useT();
  const reducedMotion = useReducedMotion();
  const instructionsId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [points, setPoints] = useState<Px[]>([]);
  const [cursor, setCursor] = useState<Px | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const drawingRef = useRef(false);
  const pointsRef = useRef<Px[]>([]);
  /** The drawing before this stroke: a stray tap must not wipe it. */
  const keptRef = useRef<Px[]>([]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
      setSize((old) => (old && old.w === w && old.h === h ? old : { w, h }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // With the keyboard, drawing starts right away.
  const ready = size !== null;
  useEffect(() => { if (ready) svgRef.current?.focus({ preventScroll: true }); }, [ready]);

  const side = size ? Math.min(size.w, size.h - MAP_ROOM) : 1;
  const bleed = useMemo(() => (size ? bleedFor(size) : null), [size]);
  const frame = useMemo<CountryFrame | null>(() => {
    if (!size || !bleed) return null;
    const projection = geoMercator()
      .rotate([-centre[0], 0])
      .center([0, centre[1]])
      .translate([size.w / 2, (size.h - MAP_ROOM) / 2])
      .scale((side / frameKm) * 6371 * Math.cos((centre[1] * Math.PI) / 180))
      .clipExtent([[-bleed.x - 2, -bleed.top - 2], [size.w + bleed.x + 2, size.h + bleed.bottom + 2]]);
    return { projection, box: [[0, 0], [size.w, size.h]], center: centre, kind: "mercator" };
  }, [size, bleed, side, centre, frameKm]);
  const land = useMemo(() => (frame && size && bleed ? buildMapPaths(features, ccn3, frame, size.w, size.h, bleed) : null), [features, ccn3, frame, size, bleed]);
  const rings = useMemo(() => ringsKm(frameKm).map((km) => ({ km, r: (km * side) / frameKm })), [frameKm, side]);

  const targetPx = useMemo(
    () => (frame ? shape.r.map((ring) => ring.map((p) => frame.projection(p as [number, number])).filter((p): p is [number, number] => Boolean(p))) : []),
    [frame, shape],
  );
  const shapePath = useMemo(() => (frame ? geoPath(frame.projection).digits(1)({ type: "MultiPolygon", coordinates: shape.r.map((ring) => [ring]) } as GeoJSON.MultiPolygon) ?? "" : ""), [frame, shape]);

  // The drawing in lon/lat survives a resize; px are only for the current frame.
  function publish(next: Px[]) {
    pointsRef.current = next;
    setPoints(next);
    const ring = withMidpoints(next);
    if (!frame || !drawingValid(ring)) { onReady(null); return; }
    const drawn = ring.map((p) => frame.projection.invert?.(p)).filter((p): p is [number, number] => Boolean(p));
    onReady({ iou: shapeIoU(targetPx, ring), drawn });
  }

  const locked = Boolean(result);
  const local = (event: React.PointerEvent): Px => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [clamp(event.clientX - rect.left, 0, rect.width), clamp(event.clientY - rect.top, 0, rect.height)];
  };
  function onDown(event: React.PointerEvent<SVGSVGElement>) {
    if (locked || drawingRef.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    drawingRef.current = true;
    setIsDrawing(true);
    setCursor(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    keptRef.current = pointsRef.current;
    pointsRef.current = [local(event)];
    setPoints(pointsRef.current);
  }
  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!drawingRef.current || locked) return;
    const point = local(event);
    const previous = pointsRef.current.at(-1);
    if (previous && Math.hypot(point[0] - previous[0], point[1] - previous[1]) < 2) return;
    pointsRef.current = [...pointsRef.current, point];
    setPoints(pointsRef.current);
  }
  function onUp(event: React.PointerEvent<SVGSVGElement>) {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setIsDrawing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    publish(drawingValid(pointsRef.current) ? pointsRef.current : keptRef.current);
  }
  function onKey(event: React.KeyboardEvent<SVGSVGElement>) {
    if (locked || !size) return;
    const step = event.shiftKey ? 32 : 8;
    const moves: Record<string, Px> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const current = cursor ?? [size.w / 2, (size.h - MAP_ROOM) / 2];
    if (moves[event.key]) {
      event.preventDefault();
      event.stopPropagation();
      setCursor([clamp(current[0] + moves[event.key][0], 0, size.w), clamp(current[1] + moves[event.key][1], 0, size.h - MAP_ROOM)]);
    } else if (event.key === " ") {
      event.preventDefault();
      setCursor(current);
      publish([...pointsRef.current, current]);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      publish(pointsRef.current.slice(0, -1));
    }
  }

  const drawnPx = useMemo<Px[]>(() => {
    if (!result || !frame) return points;
    return result.drawn.map((p) => frame.projection(p)).filter((p): p is [number, number] => Boolean(p));
  }, [result, frame, points]);
  const drawnD = drawnPx.length ? `M${drawnPx.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}${isDrawing ? "" : "Z"}` : "";
  const valid = drawingValid(withMidpoints(drawnPx));
  const centrePx = frame?.projection(centre);
  const around = useMemo(() => {
    if (!frame || !size) return [];
    const wishes = towns.flatMap((town): LabelWish[] => {
      const at = frame.projection(town.at as [number, number]);
      return at && at[0] > 6 && at[1] > 6 && at[0] < size.w - 6 && at[1] < size.h - MAP_ROOM ? [{ key: town.name, x: at[0], y: at[1], w: town.name.length * 6.8, h: 14, gap: 8 }] : [];
    });
    const placed = placeLabels(wishes, { x: 4, y: 4, w: size.w - 8, h: size.h - MAP_ROOM });
    return wishes.map((wish) => ({ ...wish, box: placed.get(wish.key) }));
  }, [frame, size, towns]);

  // Afterwards both shapes move into the part that the answer bar leaves free.
  const view = useMemo(() => {
    if (!result || !size || !cover) return HOME;
    const all = [...targetPx.flat(), ...drawnPx];
    if (!all.length) return HOME;
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    return focusView([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], size, cover, HOME, 2.5) ?? HOME;
  }, [result, size, cover, targetPx, drawnPx]);

  const first = points[0], last = points.at(-1);
  /** The number of a ring stands where neither a shape nor the edge is in its way. */
  const ringLabel = (r: number): Px[] => {
    if (!centrePx || !size) return [];
    const shapes = [...(!isDrawing && drawnPx.length > 2 ? [drawnPx] : []), ...(result ? targetPx : [])];
    return ([[0, -r], [r, 0], [-r, 0], [0, r]] as const).map(([dx, dy]): Px => [centrePx[0] + dx, centrePx[1] + dy])
      .filter(([x, y]) => x > 22 && x < size.w - 22 && y > 10 && y < size.h - MAP_ROOM
        && !shapes.some((ring) => [[x - 18, y - 6], [x, y], [x + 18, y - 6], [x - 18, y + 6], [x + 18, y + 6]].some((at) => pointInPolygon(at as LngLat, [ring]))))
      .slice(0, 1);
  };
  return (
    <div ref={boxRef} className={`absolute inset-0 overflow-hidden ${LAND_TONES}`}>
      {size && (
        <svg ref={svgRef} width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}
          className={`block select-none outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring ${locked ? "" : "cursor-crosshair"}`}
          style={{ touchAction: "none" }} role="application" tabIndex={0} aria-label={label} aria-describedby={instructionsId}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
          <g aria-hidden style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transition: reducedMotion ? undefined : "transform 420ms cubic-bezier(.2,.8,.2,1)" }}>
            {land && (
              <>
                {land.neighbors.map((d, i) => <path key={i} d={d} className="map-border" style={{ fill: NEAR_LAND }} strokeOpacity={0.7} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />)}
                <path d={land.country} className="map-land" style={{ stroke: HOME_BORDER }} strokeWidth={1.3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
            {centrePx && rings.map(({ km, r }) => (
              <g key={km}>
                <circle cx={centrePx[0]} cy={centrePx[1]} r={r} fill="none" className="map-border" strokeWidth={1.2} strokeDasharray="2 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                {ringLabel(r).map(([x, y]) => <text key={km} x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={13 / view.k} fontWeight={600} className="fill-muted-foreground font-display" stroke="var(--map-land)" strokeWidth={6 / view.k} paintOrder="stroke" strokeLinejoin="round">{t("cityfinder.draw.scale", { km })}</text>)}
              </g>
            ))}
            {around.map((town) => (
              <g key={town.key}>
                <circle cx={town.x} cy={town.y} r={3} className="fill-muted-foreground" />
                {town.box && <text x={town.box.x} y={town.box.y + 7} dy="0.35em" fontSize={13} fontWeight={600} className="fill-muted-foreground font-display" stroke="var(--map-land)" strokeWidth={3} strokeOpacity={0.85} paintOrder="stroke" strokeLinejoin="round">{town.key}</text>}
              </g>
            ))}
            {result && <path d={shapePath} style={{ fill: "color-mix(in oklab, var(--success) 34%, transparent)", stroke: "var(--success)" }} strokeWidth={2.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            {drawnD && (
              <path d={drawnD} fill={valid && !isDrawing ? "color-mix(in oklab, var(--primary) 18%, transparent)" : "none"}
                stroke="var(--primary)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={result ? "7 5" : undefined} vectorEffect="non-scaling-stroke" />
            )}
            {isDrawing && points.length > 6 && first && last && <line x1={last[0]} y1={last[1]} x2={first[0]} y2={first[1]} stroke="var(--primary)" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="3 6" strokeLinecap="round" />}
            {cursor && !locked && points.map((point, i) => <circle key={i} cx={point[0]} cy={point[1]} r={4} fill="var(--primary)" className="stroke-card" strokeWidth={1.5} />)}
            {centrePx && <circle cx={centrePx[0]} cy={centrePx[1]} r={5} fill="var(--foreground)" className="stroke-card" strokeWidth={2} />}
          </g>
          {cursor && !locked && (
            <g transform={`translate(${cursor[0]},${cursor[1]})`} stroke="var(--primary)" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
              <line x1={-11} x2={11} y1={0} y2={0} /><line x1={0} x2={0} y1={-11} y2={11} />
            </g>
          )}
        </svg>
      )}
      <p id={instructionsId} className="sr-only">{t("cityfinder.draw.instructions")}</p>
      {action && !cover && <div className="pointer-events-none absolute inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 mx-auto max-w-sm sm:inset-x-4">{action}</div>}
    </div>
  );
}

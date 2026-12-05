"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { useT } from "@/i18n/I18nProvider";
import { clamp } from "@/lib/utils";
import type { LngLat } from "./logic";
import { buildMapPaths, type MapFeature } from "./map-paths";
import type { CountryFrame } from "./projection";
import { drawingValid, shapeIoU, type CityShape, type Px } from "./shapes";

const PALETTE = [
  "[--cf-sea:color-mix(in_oklab,var(--primary)_11%,var(--background))]",
  "[--cf-land:var(--card)] dark:[--cf-land:color-mix(in_oklab,var(--foreground)_20%,var(--card))]",
  "[--cf-line:color-mix(in_oklab,var(--foreground)_62%,transparent)]",
  "[--cf-near:color-mix(in_oklab,var(--muted-foreground)_15%,var(--background))] dark:[--cf-near:color-mix(in_oklab,var(--muted-foreground)_11%,var(--background))]",
  "[--cf-near-line:color-mix(in_oklab,var(--muted-foreground)_45%,transparent)]",
].join(" ");

export interface DrawResult {
  iou: number;
  drawn: LngLat[];
}

/**
 * Step 2 of "Draw the city" (mount it with a key per round so each starts empty): a fixed-size frame around the city (coastlines and
 * borders for orientation, no hint of the urban area). Freehand with pointer
 * or touch; with the keyboard, arrows move a cursor and Space adds a corner.
 */
export function DrawPad({ features, ccn3, centre, frameKm, shape, result, onReady, label }: {
  features: readonly MapFeature[];
  ccn3: string;
  centre: LngLat;
  frameKm: number;
  shape: CityShape;
  /** After Done: the drawing and the true area are shown together. */
  result: DrawResult | null;
  /** Reports the current drawing (null while it is not a closed, usable shape). */
  onReady: (draft: DrawResult | null) => void;
  label: string;
}) {
  const { t } = useT();
  const instructionsId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [points, setPoints] = useState<Px[]>([]);
  const [cursor, setCursor] = useState<Px | null>(null);
  const drawingRef = useRef(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const pointsRef = useRef<Px[]>([]);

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

  const frame = useMemo<CountryFrame | null>(() => {
    if (!size) return null;
    const pxPerKm = Math.min(size.w, size.h) / frameKm;
    const projection = geoMercator()
      .rotate([-centre[0], 0])
      .center([0, centre[1]])
      .translate([size.w / 2, size.h / 2])
      .scale(pxPerKm * 6371 * Math.cos((centre[1] * Math.PI) / 180))
      .clipExtent([[-2, -2], [size.w + 2, size.h + 2]]);
    return { projection, box: [[0, 0], [size.w, size.h]], center: centre, kind: "mercator" };
  }, [size, centre, frameKm]);
  const land = useMemo(() => (frame && size ? buildMapPaths(features, ccn3, frame, size.w, size.h) : null), [features, ccn3, frame, size]);
  const pxPerKm = size ? Math.min(size.w, size.h) / frameKm : 1;
  const scaleKm = frameKm >= 100 ? 20 : frameKm >= 40 ? 10 : 5;

  const project = (at: LngLat): Px | null => {
    const p = frame?.projection(at);
    return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
  };
  const targetPx = useMemo(
    () => (frame ? shape.r.map((ring) => ring.map((p) => frame.projection(p as [number, number])).filter((p): p is [number, number] => Boolean(p))) : []),
    [frame, shape],
  );
  const shapePath = useMemo(() => (frame ? geoPath(frame.projection).digits(1)({ type: "MultiPolygon", coordinates: shape.r.map((ring) => [ring]) } as GeoJSON.MultiPolygon) ?? "" : ""), [frame, shape]);

  // The drawing in lon/lat survives a resize; px are only for the current frame.
  function publish(next: Px[]) {
    pointsRef.current = next;
    setPoints(next);
    if (!frame || !drawingValid(next)) { onReady(null); return; }
    const drawn = next.map((p) => frame.projection.invert?.(p)).filter((p): p is [number, number] => Boolean(p));
    onReady({ iou: shapeIoU(targetPx, next), drawn });
  }

  const locked = Boolean(result);
  const local = (event: React.PointerEvent): Px => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [clamp(event.clientX - rect.left, 0, rect.width), clamp(event.clientY - rect.top, 0, rect.height)];
  };
  function onDown(event: React.PointerEvent<SVGSVGElement>) {
    if (locked || (event.pointerType === "mouse" && event.button !== 0)) return;
    drawingRef.current = true;
    setIsDrawing(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointsRef.current = [local(event)];
    setPoints(pointsRef.current);
    onReady(null);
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
    publish(pointsRef.current);
  }
  function onKey(event: React.KeyboardEvent<SVGSVGElement>) {
    if (locked || !size) return;
    const step = event.shiftKey ? 32 : 8;
    const moves: Record<string, Px> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const current = cursor ?? [size.w / 2, size.h / 2];
    if (moves[event.key]) {
      event.preventDefault();
      event.stopPropagation();
      setCursor([clamp(current[0] + moves[event.key][0], 0, size.w), clamp(current[1] + moves[event.key][1], 0, size.h)]);
    } else if (event.key === " ") {
      event.preventDefault();
      setCursor(current);
      publish([...pointsRef.current, current]);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      publish(pointsRef.current.slice(0, -1));
    }
  }

  const drawnPx = result && frame ? result.drawn.map((p) => project(p)).filter((p): p is Px => Boolean(p)) : points;
  const drawnD = drawnPx.length ? `M${drawnPx.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}${isDrawing ? "" : "Z"}` : "";
  const valid = drawingValid(drawnPx);
  const centrePx = project(centre);

  return (
    <div ref={boxRef} className={`relative h-full w-full overflow-hidden ${PALETTE}`} style={{ background: "var(--cf-sea)" }}>
      {size && (
        <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} className={`block select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${locked ? "" : "cursor-crosshair"}`}
          style={{ touchAction: "none" }} role="application" tabIndex={0} aria-label={label} aria-describedby={instructionsId}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
          {land && (
            <g aria-hidden>
              {land.neighbors.map((d, i) => <path key={i} d={d} style={{ fill: "var(--cf-near)", stroke: "var(--cf-near-line)" }} strokeWidth={0.7} />)}
              <path d={land.country} style={{ fill: "var(--cf-land)", stroke: "var(--cf-line)" }} strokeWidth={1.2} strokeLinejoin="round" />
            </g>
          )}
          {result && <path d={shapePath} aria-hidden style={{ fill: "color-mix(in oklab, var(--success) 30%, transparent)", stroke: "var(--success)" }} strokeWidth={2} strokeLinejoin="round" />}
          {drawnD && (
            <path d={drawnD} aria-hidden fill={valid && !isDrawing ? "color-mix(in oklab, var(--primary) 16%, transparent)" : "none"}
              stroke="var(--primary)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={result ? "6 4" : undefined} />
          )}
          {centrePx && <circle cx={centrePx[0]} cy={centrePx[1]} r={4} fill="var(--foreground)" stroke="var(--card)" strokeWidth={1.5} aria-hidden />}
          {cursor && !locked && (
            <g transform={`translate(${cursor[0]},${cursor[1]})`} stroke="var(--primary)" strokeWidth={2} aria-hidden>
              <line x1={-9} x2={9} y1={0} y2={0} /><line x1={0} x2={0} y1={-9} y2={9} />
            </g>
          )}
          <g transform={`translate(12,${size.h - 14})`} aria-hidden>
            <rect x={-4} y={-18} width={scaleKm * pxPerKm + 8} height={24} rx={6} fill="var(--card)" opacity={0.85} />
            <line x1={0} x2={scaleKm * pxPerKm} y1={0} y2={0} stroke="var(--foreground)" strokeWidth={2} />
            <line x1={0} x2={0} y1={-4} y2={0} stroke="var(--foreground)" strokeWidth={2} />
            <line x1={scaleKm * pxPerKm} x2={scaleKm * pxPerKm} y1={-4} y2={0} stroke="var(--foreground)" strokeWidth={2} />
            <text x={2} y={-6} fontSize={11} fontWeight={600} fill="var(--foreground)">{t("cityfinder.draw.scale", { km: scaleKm })}</text>
          </g>
        </svg>
      )}
      <p id={instructionsId} className="sr-only">{t("cityfinder.draw.instructions")}</p>
    </div>
  );
}

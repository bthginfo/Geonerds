"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { tweenAt } from "@/lib/utils";

/** Logical size of the world maps (the SVG viewBox). */
export const MAP_W = 980;
export const MAP_H = 500;
export const MAX_ZOOM = 220;

export type Bounds = [[number, number], [number, number]];
export interface View { k: number; x: number; y: number }

/**
 * The part of the coordinate system that is really visible. The viewBox is
 * letterboxed ("meet"), so on a portrait phone the element shows far more than
 * 0…H, while one map unit shrinks to about 0.4 screen pixels.
 */
export interface MapFrame { unit: number; box: Bounds }

export function mapFrame(width: number, height: number): MapFrame {
  const unit = Math.max(0.01, Math.min(width / MAP_W, height / MAP_H));
  const halfW = width / unit / 2;
  const halfH = height / unit / 2;
  return { unit, box: [[MAP_W / 2 - halfW, MAP_H / 2 - halfH], [MAP_W / 2 + halfW, MAP_H / 2 + halfH]] };
}

/** The view that shows `bounds` as large as possible inside the visible box. */
export function fitView(bounds: Bounds, frame: MapFrame, { padding = 0.82, maxK = 40 }: { padding?: number; maxK?: number } = {}): View {
  const [[x0, y0], [x1, y1]] = bounds;
  const boxW = frame.box[1][0] - frame.box[0][0];
  const boxH = frame.box[1][1] - frame.box[0][1];
  const k = Math.max(1, Math.min(maxK, padding * Math.min(boxW / Math.max(1, x1 - x0), boxH / Math.max(1, y1 - y0))));
  return { k, x: MAP_W / 2 - (k * (x0 + x1)) / 2, y: MAP_H / 2 - (k * (y0 + y1)) / 2 };
}

export function centredView(scale: number): View {
  return { k: scale, x: ((1 - scale) * MAP_W) / 2, y: ((1 - scale) * MAP_H) / 2 };
}

/** Start scale for a whole world map: a tall phone screen gets a larger world that is cut left and right. */
export function openingScale(least: number, frame: MapFrame | null): number {
  if (!frame) return least;
  return Math.max(least, Math.min(1.9, (0.7 * (frame.box[1][1] - frame.box[0][1])) / MAP_H));
}

/** Whether `bounds` is on screen with a margin (in pixels) in the given view. */
export function boundsVisible([[x0, y0], [x1, y1]]: Bounds, view: View, frame: MapFrame, marginPx: number): boolean {
  const margin = marginPx / frame.unit;
  return x0 * view.k + view.x >= frame.box[0][0] + margin
    && x1 * view.k + view.x <= frame.box[1][0] - margin
    && y0 * view.k + view.y >= frame.box[0][1] + margin
    && y1 * view.k + view.y <= frame.box[1][1] - margin;
}

/** d3-zoom (wheel, drag, pinch) plus animated moves for a letterboxed world map. */
export function useMapZoom(svgRef: RefObject<SVGSVGElement | null>, { initialScale, home, translateExtent, embedded = false }: {
  initialScale: number;
  /** Bounds of the start view; the whole world when omitted. */
  home?: Bounds | null;
  translateExtent?: Bounds;
  /** The map sits in a page that scrolls: one finger and the wheel belong to the page. */
  embedded?: boolean;
}) {
  const [view, setView] = useState<View>(() => centredView(initialScale));
  const [frame, setFrame] = useState<MapFrame | null>(null);
  const viewRef = useRef(view);
  const frameRef = useRef<MapFrame | null>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const tweenRef = useRef<number | null>(null);
  const targetRef = useRef<View>(view);
  /** The player has dragged or zoomed since the last automatic move: leave the view alone. */
  const touchedRef = useRef(false);

  const stop = useCallback(() => {
    if (tweenRef.current != null) cancelAnimationFrame(tweenRef.current);
    tweenRef.current = null;
  }, []);

  const extentKey = JSON.stringify(translateExtent ?? null);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (!width || !height) return;
      const old = frameRef.current;
      const next = mapFrame(width, height);
      if (old && Math.abs(old.unit - next.unit) < 1e-4 && Math.abs(old.box[1][1] - next.box[1][1]) < 0.5) return;
      frameRef.current = next;
      setFrame(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    const selection = select(svg);
    const extent = JSON.parse(extentKey) as Bounds | null;
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent(() => frameRef.current?.box ?? [[0, 0], [MAP_W, MAP_H]])
      .scaleExtent([1, MAX_ZOOM])
      .translateExtent(extent ?? [[-16, -16], [MAP_W + 16, MAP_H + 48]])
      .on("start", (event) => { if (event.sourceEvent) { stop(); touchedRef.current = true; } })
      .on("zoom", (event) => {
        const next = { k: event.transform.k, x: event.transform.x, y: event.transform.y };
        viewRef.current = next;
        setView(next);
      });
    if (embedded) behavior.filter((event: Event & { ctrlKey?: boolean; button?: number; touches?: TouchList }) => event.type === "wheel" ? !!event.ctrlKey : event.touches ? event.touches.length > 1 : !event.button);
    zoomRef.current = behavior;
    selection.call(behavior);
    selection.on("dblclick.zoom", null);
    const current = viewRef.current;
    selection.call(behavior.transform, zoomIdentity.translate(current.x, current.y).scale(current.k));
    return () => { observer.disconnect(); stop(); selection.on(".zoom", null); zoomRef.current = null; };
  }, [svgRef, extentKey, embedded, stop]);

  const moveTo = useCallback((wanted: View, animate = true) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    stop();
    touchedRef.current = false;
    const selection = select(svg);
    const extent = (behavior.extent() as (this: SVGSVGElement, d: unknown) => Bounds).call(svg, undefined);
    // Programmatic moves obey the same limits as gestures, or the next drag would jump.
    const target = behavior.constrain()(zoomIdentity.translate(wanted.x, wanted.y).scale(wanted.k), extent, behavior.translateExtent());
    targetRef.current = target;
    const apply = ({ k, x, y }: View) => selection.call(behavior.transform, zoomIdentity.translate(x, y).scale(k));
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(target); return; }
    const from = viewRef.current;
    // Interpolate the visible centre together with the zoom, so nothing swings off screen.
    const centre = (v: View): [number, number] => [(MAP_W / 2 - v.x) / v.k, (MAP_H / 2 - v.y) / v.k];
    const a = centre(from), b = centre(target);
    const start = performance.now();
    const step = (now: number) => {
      const p = tweenAt(now, start, 420);
      if (p >= 1) { tweenRef.current = null; apply(target); return; }
      const e = 1 - (1 - p) ** 3;
      const k = from.k * (target.k / from.k) ** e;
      const blend = Math.abs(target.k - from.k) < 1e-3 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / target.k);
      const cx = a[0] + (b[0] - a[0]) * blend, cy = a[1] + (b[1] - a[1]) * blend;
      apply({ k, x: MAP_W / 2 - k * cx, y: MAP_H / 2 - k * cy });
      tweenRef.current = requestAnimationFrame(step);
    };
    tweenRef.current = requestAnimationFrame(step);
  }, [svgRef, stop]);

  const zoomBy = useCallback((factor: number, at?: [number, number]) => {
    // Quick repeated presses add up instead of restarting from the half-way view.
    const { k, x, y } = !at && tweenRef.current != null ? targetRef.current : viewRef.current;
    const [px, py] = at ?? [MAP_W / 2, MAP_H / 2];
    const next = Math.max(1, Math.min(MAX_ZOOM, k * factor));
    // Bring the tapped point to the middle; the buttons keep the middle where it is.
    moveTo({ k: next, x: MAP_W / 2 - ((px - x) / k) * next, y: MAP_H / 2 - ((py - y) / k) * next });
    touchedRef.current = true;
  }, [moveTo]);

  const panBy = useCallback((dx: number, dy: number) => {
    const svg = svgRef.current;
    if (svg && zoomRef.current) select(svg).call(zoomRef.current.translateBy, dx, dy);
  }, [svgRef]);

  const goHome = useCallback((animate = true) => {
    const current = frameRef.current;
    if (home && current) moveTo(fitView(home, current, { padding: 0.94 }), animate);
    else moveTo(centredView(openingScale(initialScale, current)), animate);
  }, [home, initialScale, moveTo]);

  // First layout (and a late-loading region): start on the home view without animation.
  const placedRef = useRef("");
  const homeKey = home?.join(",") ?? "world";
  useEffect(() => {
    if (!frame || placedRef.current === homeKey) return;
    placedRef.current = homeKey;
    goHome(false);
  }, [frame, homeKey, goHome]);

  return { view, viewRef, frame, frameRef, touchedRef, moveTo, zoomBy, panBy, goHome };
}

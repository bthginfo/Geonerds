"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Maximize, Minus, Plus } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { useT } from "@/i18n/I18nProvider";
import { COUNTRIES, countryName } from "@/data/countries";
import type { Locale } from "@/lib/types";
import { clamp } from "@/lib/utils";
import { HOME_LAND, nameSpots, SEA } from "./atlas-names";
import { alongLine, overlap, placeLabels, placeSign, type LabelWish } from "./labels";
import type { Accuracy, LngLat } from "./logic";
import { buildMapPaths, type MapFeature, type MapPaths } from "./map-paths";
import { fitCountryProjection, frameWidthKm, type CountryFrame } from "./projection";
import type { Region, RegionSet } from "./regions";
import { bleedFor, focusView, HOME, MIN_REVEAL_K, type Box, type Size, type View } from "./view";

export interface CountryMapHandle {
  /** Moves the pin by screen pixels (placing it at the view centre first), panning when it nears the edge. */
  nudge: (dx: number, dy: number) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
}

/** A city that has already been asked. */
export interface MapPlace {
  key: string;
  at: LngLat;
  name: string;
  capital?: boolean;
  /** On the final map: how close the guess was, and where it was. */
  tone?: Accuracy;
  guess?: LngLat;
}

/** Height of the row of buttons at the lower edge; the country is fitted above it. */
export const MAP_ROOM = 74;
/** Blue of a motorway sign, the same in both themes. */
export const SIGN_BLUE = "#0b57a3";

export const TONE_FILL: Record<Accuracy, string> = {
  perfect: "var(--success)",
  good: "var(--success)",
  near: "var(--warning)",
  miss: "var(--danger)",
};
/** The surroundings step back behind the country that is being played, but stay land: grey, not another blue. */
export const NEAR_LAND = "var(--near-land)";
/** Defines NEAR_LAND for both themes; goes on the box around a map. */
export const LAND_TONES = "[--near-land:color-mix(in_oklab,var(--map-land)_90%,black)] dark:[--near-land:color-mix(in_oklab,var(--map-land)_62%,var(--map-sea))]";
export const HOME_BORDER = "color-mix(in oklab, var(--map-border) 45%, var(--foreground))";

let pen: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, px: number, weight: number, family: string): number {
  if (pen === undefined) pen = document.createElement("canvas").getContext("2d");
  if (!pen) return text.length * px * 0.5;
  pen.font = `${weight} ${px}px ${family}`;
  return pen.measureText(text).width;
}

const BY_NUMBER = new Map(COUNTRIES.filter((country) => country.ccn3).map((country) => [String(country.ccn3).padStart(3, "0"), country]));
const CELL = 5;
const NAME_SIZES = [16, 13, 11.5];

interface AtlasName { id: string; name: string; at: [number, number]; px: number; width: number }

/** Names of the surrounding countries, each where its visible part has the most room. */
function atlasNames(paths: MapPaths, size: Size, locale: Locale, family: string): AtlasName[] {
  const cols = Math.floor(size.w / CELL), rows = Math.floor((size.h - MAP_ROOM) / CELL);
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || cols < 10 || rows < 10) return [];
  context.scale(1 / CELL, 1 / CELL);
  const named = paths.neighborIds.flatMap((id, index) => (BY_NUMBER.has(id) ? [{ id, index }] : []));
  paths.neighbors.forEach((d, index) => {
    const own = named.findIndex((entry) => entry.index === index);
    context.fillStyle = `rgb(${own + 1}, 0, ${own < 0 ? 255 : 0})`;
    context.fill(new Path2D(d));
  });
  context.fillStyle = "rgb(0, 255, 0)";
  context.fill(new Path2D(paths.country));
  const pixels = context.getImageData(0, 0, cols, rows).data;
  const owner = new Int16Array(cols * rows);
  for (let i = 0; i < owner.length; i++) {
    const [red, green, blue, alpha] = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3]];
    owner[i] = alpha < 40 ? SEA : green > 40 || blue > 40 ? HOME_LAND : red;
  }
  const names = named.map(({ id }) => countryName(BY_NUMBER.get(id)!, locale));
  const sizes = new Map(names.map((name, i) => [i + 1, NAME_SIZES.map((px) => [(textWidth(name, px, 600, family) * 1.06) / CELL + 1, (px * 1.1) / CELL] as const)]));
  return [...nameSpots(owner, cols, rows, sizes)].map(([own, spot]) => {
    const name = names[own - 1], px = NAME_SIZES[spot.size];
    return { id: named[own - 1].id, name, px, at: [(spot.x + 0.5) * CELL, (spot.y + 0.5) * CELL], width: textWidth(name, px, 600, family) + name.length * px * 0.03 };
  });
}

export function CountryMap({
  ref,
  features,
  ccn3,
  framePoints,
  pin,
  onPin,
  places = [],
  target = null,
  measured = 1,
  viewKey,
  label,
  regions,
  highlights = [],
  cover = null,
  action,
}: {
  ref?: Ref<CountryMapHandle>;
  features: readonly MapFeature[];
  ccn3: string;
  /** Points that define the play region (see playRegionPoints). */
  framePoints: readonly LngLat[];
  pin: LngLat | null;
  /** Omit to make the map read-only (zoom and pan still work). */
  onPin?: (at: LngLat) => void;
  places?: readonly MapPlace[];
  /** The city that was asked for, once the answer is given. */
  target?: { at: LngLat; name: string } | null;
  /** 0 … 1: how far the measuring lines have run out. */
  measured?: number;
  /** Changing it returns to the whole-country view. */
  viewKey: string;
  label: string;
  /** Regions mode: state/province borders drawn over the country. */
  regions?: RegionSet | null;
  /** Regions to tint: the pin's region and, after the reveal, the city's. */
  highlights?: { region: Region; tone: "pin" | "truth" }[];
  /** Size of the answer bar over the lower left corner. */
  cover?: Size | null;
  /** Goes next to the zoom buttons at the lower edge. */
  action?: React.ReactNode;
}) {
  const { t, locale } = useT();
  const reducedMotion = useReducedMotion();
  const instructionsId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const tapRef = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const pointersRef = useRef(new Set<number>());
  const tweenRef = useRef<number | null>(null);
  const viewRef = useRef<View>(HOME);
  const [size, setSize] = useState<Size | null>(null);
  const [family, setFamily] = useState("sans-serif");
  const [view, setView] = useState<View>(HOME);
  const [focused, setFocused] = useState(false);
  /** Counts pins set by hand: only those drop from above, not every step with the arrow keys. */
  const [drops, setDrops] = useState(0);
  /** On the final map, a tap asks for the name of a dot. */
  const [asked, setAsked] = useState<string | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      setSize((old) => (old && old.w === w && old.h === h ? old : { w, h }));
    };
    measure();
    setFamily(getComputedStyle(box).fontFamily);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const bleed = useMemo(() => (size ? bleedFor(size) : null), [size]);
  const frame = useMemo<CountryFrame | null>(
    () => (size && bleed && framePoints.length ? fitCountryProjection(framePoints, size.w, size.h, 0.05, { bottom: MAP_ROOM }, bleed) : null),
    [framePoints, size, bleed],
  );
  const paths = useMemo(
    () => (frame && size && bleed ? buildMapPaths(features, ccn3, frame, size.w, size.h, bleed) : null),
    [features, ccn3, frame, size, bleed],
  );
  const names = useMemo(() => (paths && size ? atlasNames(paths, size, locale, family) : []), [paths, size, locale, family]);
  const regionPaths = useMemo(() => {
    if (!regions || !frame) return null;
    const path = geoPath(frame.projection).digits(1);
    const byId = new Map<string, string>();
    for (const region of regions.regions) byId.set(region.id, path(region.geometry) ?? "");
    return { borders: path(regions.borders) ?? "", byId };
  }, [regions, frame]);
  const maxZoom = useMemo(() => (frame && size ? clamp(frameWidthKm(frame, size.w, size.h) / 15, 4, 64) : 8), [frame, size]);

  // d3-zoom: wheel, drag and pinch. Taps are handled separately below.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !size) return;
    const selection = select(svg);
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent([[0, 0], [size.w, size.h]])
      .on("zoom", (event) => {
        const next = { k: event.transform.k, x: event.transform.x, y: event.transform.y };
        viewRef.current = next;
        setView(next);
      });
    zoomRef.current = behavior;
    selection.call(behavior);
    selection.on("dblclick.zoom", null); // a second tap moves the pin instead
    selection.call(behavior.transform, zoomIdentity);
    return () => {
      selection.on(".zoom", null);
      zoomRef.current = null;
    };
  }, [size]);

  // While an answer bar covers part of the map, the view may leave the country a little.
  const covered = cover?.h ?? 0;
  useEffect(() => {
    if (!size || !bleed) return;
    zoomRef.current?.scaleExtent([covered ? MIN_REVEAL_K : 1, maxZoom])
      .translateExtent(covered ? [[-bleed.x, -bleed.top], [size.w + bleed.x, size.h + Math.max(bleed.bottom, covered)]] : [[0, 0], [size.w, size.h]]);
  }, [size, bleed, covered, maxZoom]);

  const applyView = useCallback((to: View, animate: boolean) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    if (tweenRef.current != null) cancelAnimationFrame(tweenRef.current);
    const selection = select(svg);
    const set = (next: View) => selection.call(behavior.transform, zoomIdentity.translate(next.x, next.y).scale(next.k));
    if (!animate) { set(to); return; }
    const from = viewRef.current;
    const start = performance.now();
    const step = (now: number) => {
      const p = clamp((now - start) / 420, 0, 1);
      const e = 1 - (1 - p) ** 3;
      set({ k: from.k * (to.k / from.k) ** e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      tweenRef.current = p < 1 ? requestAnimationFrame(step) : null;
    };
    tweenRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => () => { if (tweenRef.current != null) cancelAnimationFrame(tweenRef.current); }, []);

  // New question: back to the whole country. A new size starts there anyway.
  const shownKey = useRef(viewKey);
  useEffect(() => {
    if (shownKey.current === viewKey) return;
    shownKey.current = viewKey;
    applyView(HOME, !reducedMotion);
  }, [viewKey, applyView, reducedMotion]);

  const project = useCallback((at: LngLat): [number, number] | null => {
    const p = frame?.projection(at);
    return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
  }, [frame]);
  const toScreen = useCallback((at: LngLat, tr: View = viewRef.current): [number, number] | null => {
    const p = project(at);
    return p ? [p[0] * tr.k + tr.x, p[1] * tr.k + tr.y] : null;
  }, [project]);
  const fromScreen = useCallback((x: number, y: number): LngLat | null => {
    const tr = viewRef.current;
    const ll = frame?.projection.invert?.([(x - tr.x) / tr.k, (y - tr.y) / tr.k]);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1]) || Math.abs(ll[1]) > 90) return null;
    const lng = ((ll[0] + 540) % 360) - 180;
    return [lng, ll[1]];
  }, [frame]);

  // After an answer, pin and city stay in the part of the map that the answer bar leaves free.
  const focusKey = target && pin && covered ? `${pin.join()};${target.at.join()};${covered}` : "";
  useEffect(() => {
    if (!focusKey || !target || !pin || !size) return;
    const points = [pin, target.at].map(project).filter((point): point is [number, number] => point !== null);
    const next = focusView(points, size, cover, viewRef.current, maxZoom);
    if (next) applyView(next, !reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, frame]);

  const zoomBy = useCallback((factor: number) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior || !size) return;
    const anchor = pin ? toScreen(pin) : null;
    const inside = anchor && anchor[0] >= 0 && anchor[0] <= size.w && anchor[1] >= 0 && anchor[1] <= size.h;
    behavior.scaleBy(select(svg), factor, inside ? anchor : [size.w / 2, (size.h - covered) / 2]);
  }, [pin, size, covered, toScreen]);

  const nudge = useCallback((dx: number, dy: number) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!size || !svg || !behavior) return;
    if (!onPin) { behavior.translateBy(select(svg), (-4 * dx) / viewRef.current.k, (-4 * dy) / viewRef.current.k); return; }
    const current = pin ? toScreen(pin) : null;
    if (!current) {
      const centre = fromScreen(size.w / 2, (size.h - MAP_ROOM) / 2);
      if (centre) onPin(centre);
      return;
    }
    let x = current[0] + dx;
    let y = current[1] + dy;
    const edge = Math.min(40, size.w * 0.1, size.h * 0.1), floor = size.h - MAP_ROOM;
    const overflowX = x < edge ? x - edge : x > size.w - edge ? x - (size.w - edge) : 0;
    const overflowY = y < edge ? y - edge : y > floor ? y - floor : 0;
    if (overflowX || overflowY) {
      const before = viewRef.current;
      behavior.translateBy(select(svg), -overflowX / before.k, -overflowY / before.k);
      const after = viewRef.current;
      x += after.x - before.x;
      y += after.y - before.y;
    }
    const next = fromScreen(clamp(x, 0, size.w), clamp(y, 0, size.h));
    if (next) onPin(next);
  }, [onPin, pin, size, toScreen, fromScreen]);

  const resetView = useCallback(() => applyView(HOME, !reducedMotion), [applyView, reducedMotion]);

  useImperativeHandle(ref, () => ({ nudge, zoomBy, resetView }), [nudge, zoomBy, resetView]);

  useEffect(() => {
    const release = (event: PointerEvent) => { pointersRef.current.delete(event.pointerId); };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, []);

  function onPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointersRef.current.add(event.pointerId);
    tapRef.current = pointersRef.current.size === 1 ? { x: event.clientX, y: event.clientY, time: Date.now(), id: event.pointerId } : null;
  }
  function onPointerUp(event: React.PointerEvent<SVGSVGElement>) {
    pointersRef.current.delete(event.pointerId);
    const start = tapRef.current;
    tapRef.current = null;
    if (!start || start.id !== event.pointerId || pointersRef.current.size > 0) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8 || Date.now() - start.time > 600) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    if (!onPin) {
      const [near] = places.map((place) => ({ key: place.key, at: toScreen(place.at) }))
        .flatMap(({ key, at }) => (at ? [{ key, far: Math.hypot(at[0] - x, at[1] - y) }] : []))
        .sort((a, b) => a.far - b.far);
      setAsked(near && near.far < 30 ? near.key : null);
      return;
    }
    const at = fromScreen(x, y);
    if (at) { setDrops((n) => n + 1); onPin(at); }
  }

  const land = useMemo(() => paths && (
    <>
      {paths.neighbors.map((d, i) => (
        <path key={i} d={d} className="map-border" style={{ fill: NEAR_LAND }} strokeOpacity={0.7} strokeWidth={0.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      ))}
      <path d={paths.country} className="map-land" style={{ stroke: HOME_BORDER }} strokeWidth={1.4} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </>
  ), [paths]);

  const pinXY = pin ? toScreen(pin, view) : null;
  const targetXY = target ? toScreen(target.at, view) : null;
  const moved = Math.abs(view.k - 1) > 0.01 || Math.abs(view.x) > 2 || Math.abs(view.y) > 2;

  const labels = useMemo(() => {
    if (!size) return { names: new Map<string, Box>(), sign: null as Box | null, around: [] as AtlasName[] };
    const bounds: Box = { x: 4, y: 4, w: size.w - 8, h: size.h - 8 };
    // Either the answer bar or the zoom buttons lie over the lower left corner.
    const corner: Box = cover ? { x: 0, y: size.h - cover.h, w: cover.w, h: cover.h } : { x: 8, y: size.h - 68, w: 100, h: 60 };
    const pinBox: Box[] = [corner, ...(pinXY ? [{ x: pinXY[0] - 10, y: pinXY[1] - 28, w: 20, h: 30 }] : [])];
    let sign: Box | null = null;
    if (target && targetXY) {
      const wish: LabelWish = { key: "target", x: targetXY[0], y: targetXY[1], w: textWidth(target.name, 15, 700, family) + 16, h: 25, gap: 12 };
      sign = placeSign(wish, bounds, pinBox, pinXY ? alongLine(pinXY, targetXY) : []);
    }
    // The capital and the latest finds matter most; on the final map also the dot just tapped.
    const order = [...places].reverse().sort((a, b) => Number(b.key === asked) - Number(a.key === asked) || Number(b.capital ?? false) - Number(a.capital ?? false));
    const wishes = order.flatMap((place): LabelWish[] => {
      const at = toScreen(place.at, view);
      return at ? [{ key: place.key, x: at[0], y: at[1], w: textWidth(place.name, 13, 600, family), h: 14, gap: 8 }] : [];
    });
    const targetDot: Box[] = targetXY ? [{ x: targetXY[0] - 8, y: targetXY[1] - 8, w: 16, h: 16 }] : [];
    const lines = target ? (pinXY && targetXY ? alongLine(pinXY, targetXY) : [])
      : places.flatMap((place) => {
        const from = place.guess && toScreen(place.guess, view), to = toScreen(place.at, view);
        return from && to ? alongLine(from, to) : [];
      });
    const placed = placeLabels(wishes, bounds, [...pinBox, ...targetDot, ...(sign ? [sign] : [])], lines);
    // A neighbour's name is there in full or not at all, and never reads as part of a city's name.
    const written = [...placed.values(), ...(sign ? [sign] : [])];
    const around = names.filter((entry) => {
      const box: Box = { x: entry.at[0] * view.k + view.x - entry.width / 2, y: entry.at[1] * view.k + view.y - entry.px / 2, w: entry.width, h: entry.px };
      return box.x >= bounds.x && box.y >= bounds.y && box.x + box.w <= bounds.x + bounds.w && box.y + box.h <= bounds.y + bounds.h
        && !overlap(box, corner) && !written.some((other) => overlap(box, other, 9));
    });
    return { names: placed, sign, around };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, cover, places, target, pin, view, family, asked, names, toScreen]);

  /** On the final map the lines run out one after the other. */
  const runOut = (index: number) => (target ? measured : clamp((measured * (places.length + 2) - index) / 3, 0, 1));
  const line = (key: string, from: [number, number], to: [number, number], share: number, color: string, width: number) => {
    const x2 = from[0] + (to[0] - from[0]) * share, y2 = from[1] + (to[1] - from[1]) * share;
    return (
      <g key={key} strokeLinecap="round">
        <line x1={from[0]} y1={from[1]} x2={x2} y2={y2} className="stroke-card" strokeOpacity={0.85} strokeWidth={width + 3} />
        <line x1={from[0]} y1={from[1]} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={`${width * 0.1} ${width * 2.4}`} />
      </g>
    );
  };

  return (
    <div ref={boxRef} className={`absolute inset-0 overflow-hidden font-display ${LAND_TONES}`}>
      {size && (
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className={`block select-none outline-none! ${onPin ? "cursor-crosshair" : "cursor-grab"}`}
          style={{ touchAction: "none" }}
          role="application"
          tabIndex={0}
          aria-label={label}
          aria-describedby={instructionsId}
          onPointerDown={(event) => { setFocused(false); onPointerDown(event); }}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => { pointersRef.current.delete(event.pointerId); tapRef.current = null; }}
          onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
          onBlur={() => setFocused(false)}
        >
          <rect width={size.w} height={size.h} fill="transparent" />
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {land}
            {regionPaths && (
              <g aria-hidden className="pointer-events-none">
                {highlights.map(({ region, tone }) => (
                  <path key={`${tone}-${region.id}`} d={regionPaths.byId.get(region.id) ?? ""}
                    style={{ fill: `color-mix(in oklab, var(${tone === "truth" ? "--success" : "--primary"}) 26%, transparent)`, stroke: `var(${tone === "truth" ? "--success" : "--primary"})` }}
                    strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                ))}
                <path d={regionPaths.borders} className="map-border" fill="none" strokeWidth={0.9} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
              </g>
            )}
          </g>
          <g aria-hidden className="pointer-events-none">
            {labels.around.map((entry) => (
              <text key={entry.id} x={entry.at[0] * view.k + view.x} y={entry.at[1] * view.k + view.y} dy="0.35em" textAnchor="middle" fontSize={entry.px} fontWeight={600} letterSpacing="0.03em"
                className="fill-muted-foreground" fillOpacity={0.85}>{entry.name}</text>
            ))}

            {!target && places.map((place, index) => {
              const from = place.guess && toScreen(place.guess, view), to = toScreen(place.at, view), share = runOut(index);
              if (!from || !to || !place.tone || !share || Math.hypot(from[0] - to[0], from[1] - to[1]) < 9) return null;
              return (
                <g key={`way-${place.key}`}>
                  {line(place.key, from, to, share, TONE_FILL[place.tone], 2.2)}
                  <circle cx={from[0]} cy={from[1]} r={3.6} className="fill-card" stroke={TONE_FILL[place.tone]} strokeWidth={2} />
                </g>
              );
            })}

            {places.map((place, index) => {
              const at = toScreen(place.at, view);
              if (!at || (place.tone && place.guess && runOut(index) < 1)) return null;
              const box = labels.names.get(place.key);
              const strong = Boolean(place.tone) || place.capital;
              return (
                <g key={place.key}>
                  {place.capital
                    ? <path transform={`translate(${at[0]},${at[1]})`} d="M0,-7 L2,-2.2 L7.1,-2 L3.1,1.2 L4.5,6.1 L0,3.2 L-4.5,6.1 L-3.1,1.2 L-7.1,-2 L-2,-2.2 Z" className="stroke-card" fill={place.tone ? TONE_FILL[place.tone] : "var(--foreground)"} strokeWidth={1.3} strokeLinejoin="round" paintOrder="stroke" />
                    : <circle cx={at[0]} cy={at[1]} r={place.tone ? 5 : 3.4} className="stroke-card" fill={place.tone ? TONE_FILL[place.tone] : "var(--foreground)"} strokeWidth={1.6} />}
                  {box && (
                    <text x={box.x} y={box.y + box.h / 2} dy="0.35em" fontSize={13} fontWeight={600} paintOrder="stroke" strokeWidth={3} strokeLinejoin="round"
                      stroke="var(--map-land)" strokeOpacity={0.85} className="fill-foreground" fillOpacity={strong ? 1 : 0.78}>{place.name}</text>
                  )}
                </g>
              );
            })}

            {target && pinXY && targetXY && line("measure", pinXY, targetXY, measured, "var(--foreground)", 3)}
            {targetXY && target && measured >= 1 && <circle cx={targetXY[0]} cy={targetXY[1]} r={6.5} fill={SIGN_BLUE} stroke="#fff" strokeWidth={2.5} />}
            {pinXY && (
              <g transform={`translate(${pinXY[0]},${pinXY[1]})`}>
                <g key={drops} className={drops ? "pin-drop motion-reduce:animate-none" : undefined}>
                  <ellipse cx={0} cy={0} rx={4} ry={1.6} fill="var(--foreground)" opacity={0.3} />
                  <path d="M0,0 C-1.6,-5 -9,-10.5 -9,-18 A9,9 0 1 1 9,-18 C9,-10.5 1.6,-5 0,0 Z" fill="var(--primary)" className="stroke-card" strokeWidth={2} strokeLinejoin="round" />
                  <circle cx={0} cy={-18} r={3.2} className="fill-card" />
                </g>
              </g>
            )}
            {target && labels.sign && measured >= 1 && (
              <g transform={`translate(${labels.sign.x},${labels.sign.y})`} style={{ filter: "drop-shadow(0 2px 3px rgb(0 0 0 / .35))" }}>
                <g className="pin-drop motion-reduce:animate-none">
                  <rect width={labels.sign.w} height={labels.sign.h} rx={6} fill={SIGN_BLUE} />
                  <rect x={1.8} y={1.8} width={labels.sign.w - 3.6} height={labels.sign.h - 3.6} rx={4.4} fill="none" stroke="#fff" strokeWidth={1.3} />
                  <text x={labels.sign.w / 2} y={labels.sign.h / 2} dy="0.35em" textAnchor="middle" fontSize={15} fontWeight={700} fill="#fff">{target.name}</text>
                </g>
              </g>
            )}
            {focused && onPin && !pin && (
              <g transform={`translate(${size.w / 2},${(size.h - MAP_ROOM) / 2})`} stroke="var(--primary)" strokeWidth={2} strokeLinecap="round">
                <line x1={-12} x2={-4} y1={0} y2={0} /><line x1={4} x2={12} y1={0} y2={0} />
                <line x1={0} x2={0} y1={-12} y2={-4} /><line x1={0} x2={0} y1={4} y2={12} />
              </g>
            )}
          </g>
        </svg>
      )}
      {focused && <div className="pointer-events-none absolute inset-0 ring-3 ring-inset ring-ring" aria-hidden />}
      <p id={instructionsId} className="sr-only">{t(onPin ? "cityfinder.map.instructions" : "cityfinder.map.look")}</p>

      {moved && !cover && (
        <button type="button" onClick={resetView} aria-label={t("cityfinder.zoomReset")} title={t("cityfinder.zoomReset")}
          className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-2xl bg-card text-foreground shadow-lg ring-1 ring-border/70 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Maximize className="h-[18px] w-[18px]" aria-hidden />
        </button>
      )}
      {/* The answer bar takes this place: by then the map has moved to pin and city by itself. */}
      {!cover && <div className="pointer-events-none absolute inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex items-end gap-2 font-sans sm:inset-x-4">
        <div className="pointer-events-auto flex shrink-0 overflow-hidden rounded-2xl bg-card shadow-lg ring-1 ring-border/70">
          <ZoomButton label={t("cityfinder.zoomOut")} onClick={() => zoomBy(0.5)}><Minus className="h-5 w-5" aria-hidden /></ZoomButton>
          <span className="my-2.5 w-px bg-border" aria-hidden />
          <ZoomButton label={t("cityfinder.zoomIn")} onClick={() => zoomBy(2)}><Plus className="h-5 w-5" aria-hidden /></ZoomButton>
        </div>
        {action && <div className="pointer-events-auto min-w-0 flex-1 sm:mx-auto sm:max-w-sm">{action}</div>}
      </div>}
    </div>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="grid h-13 w-11 place-items-center text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary active:bg-muted">
      {children}
    </button>
  );
}

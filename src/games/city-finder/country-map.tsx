"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Maximize, Minus, Plus } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { useT } from "@/i18n/I18nProvider";
import { clamp } from "@/lib/utils";
import type { Accuracy, LngLat } from "./logic";
import { fitAroundControls, frameWidthKm, type ControlsSide, type CountryFrame } from "./projection";
import { buildMapPaths, type MapFeature } from "./map-paths";
import type { Region, RegionSet } from "./regions";

export interface CountryMapHandle {
  /** Moves the pin by screen pixels (placing it at the view centre first), panning when it nears the edge. */
  nudge: (dx: number, dy: number) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
}

export interface MapMarker {
  key: string;
  at: LngLat;
  kind: "truth" | "capital" | "numbered";
  label?: string;
  tone?: Accuracy;
  n?: number;
}

export interface MapLink {
  key: string;
  from: LngLat;
  to: LngLat;
  tone?: Accuracy;
}

interface Transform { k: number; x: number; y: number }

/** Space kept free for the zoom buttons (44 px + margins). */
const CONTROLS_ROOM = 58;

/** Map colours derive from the theme tokens; dark mode lifts the chosen country above its neighbours. */
const PALETTE = [
  "[--cf-sea:color-mix(in_oklab,var(--primary)_11%,var(--background))]",
  "[--cf-land:var(--card)] dark:[--cf-land:color-mix(in_oklab,var(--foreground)_20%,var(--card))]",
  "[--cf-line:color-mix(in_oklab,var(--foreground)_62%,transparent)]",
  "[--cf-near:color-mix(in_oklab,var(--muted-foreground)_15%,var(--background))] dark:[--cf-near:color-mix(in_oklab,var(--muted-foreground)_11%,var(--background))]",
  "[--cf-near-line:color-mix(in_oklab,var(--muted-foreground)_45%,transparent)]",
  "[--cf-region-line:color-mix(in_oklab,var(--muted-foreground)_70%,transparent)]",
  "[--cf-pin:color-mix(in_oklab,var(--primary)_20%,transparent)] dark:[--cf-pin:color-mix(in_oklab,var(--primary)_28%,transparent)]",
  "[--cf-truth:color-mix(in_oklab,var(--success)_24%,transparent)] dark:[--cf-truth:color-mix(in_oklab,var(--success)_30%,transparent)]",
].join(" ");
const TONE_FILL: Record<Accuracy, string> = {
  perfect: "var(--success)",
  good: "var(--success)",
  near: "var(--warning)",
  miss: "var(--danger)",
};

export function CountryMap({
  ref,
  features,
  ccn3,
  framePoints,
  pin,
  onPin,
  markers = [],
  links = [],
  rings = [],
  focus,
  viewKey,
  label,
  regions,
  highlights = [],
}: {
  ref?: Ref<CountryMapHandle>;
  features: readonly MapFeature[];
  ccn3: string;
  /** Points that define the play region (see playRegionPoints). */
  framePoints: readonly LngLat[];
  pin: LngLat | null;
  /** Omit to make the map read-only (zoom and pan still work). */
  onPin?: (at: LngLat) => void;
  markers?: MapMarker[];
  links?: MapLink[];
  /** Small rings, e.g. the player's earlier pins on the summary map. */
  rings?: { key: string; at: LngLat }[];
  /** When this list changes, the view widens (if needed) so every point is visible. */
  focus?: LngLat[] | null;
  /** Changing it returns to the whole-country view. */
  viewKey: string;
  label: string;
  /** Regions mode: state/province borders drawn over the country. */
  regions?: RegionSet | null;
  /** Regions to tint: the pin's region and, after the reveal, the city's. */
  highlights?: { region: Region; tone: "pin" | "truth" }[];
}) {
  const { t } = useT();
  const reducedMotion = useReducedMotion();
  const instructionsId = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const tapRef = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const pointersRef = useRef(new Set<number>());
  const tweenRef = useRef<number | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<Transform>({ k: 1, x: 0, y: 0 });
  const [focused, setFocused] = useState(false);
  const viewRef = useRef<Transform>({ k: 1, x: 0, y: 0 });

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
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const frame = useMemo<(CountryFrame & { controls: ControlsSide }) | null>(
    () => (size && framePoints.length ? fitAroundControls(framePoints, size.w, size.h, CONTROLS_ROOM) : null),
    [framePoints, size],
  );
  const paths = useMemo(
    () => (frame && size ? buildMapPaths(features, ccn3, frame, size.w, size.h) : null),
    [features, ccn3, frame, size],
  );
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
      .scaleExtent([1, maxZoom])
      .translateExtent([[0, 0], [size.w, size.h]])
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
  }, [size, maxZoom]);

  const applyTransform = useCallback((target: Transform, animate: boolean) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    if (tweenRef.current != null) cancelAnimationFrame(tweenRef.current);
    const selection = select(svg);
    const to = zoomIdentity.translate(target.x, target.y).scale(target.k);
    if (!animate) { selection.call(behavior.transform, to); return; }
    const from = viewRef.current;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 380);
      const e = 1 - (1 - p) ** 3;
      const k = from.k * (target.k / from.k) ** e;
      const x = from.x + (target.x - from.x) * e;
      const y = from.y + (target.y - from.y) * e;
      selection.call(behavior.transform, zoomIdentity.translate(x, y).scale(k));
      tweenRef.current = p < 1 ? requestAnimationFrame(step) : null;
    };
    tweenRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => () => { if (tweenRef.current != null) cancelAnimationFrame(tweenRef.current); }, []);

  // New round (or new size): back to the whole country.
  useEffect(() => {
    applyTransform({ k: 1, x: 0, y: 0 }, false);
  }, [viewKey, applyTransform, size, maxZoom]);

  const project = useCallback((at: LngLat): [number, number] | null => {
    const p = frame?.projection(at);
    return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
  }, [frame]);
  const toScreen = useCallback((at: LngLat, tr: Transform = viewRef.current): [number, number] | null => {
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

  // Reveal: keep both the pin and the answer in view.
  const focusKey = focus?.map((point) => point.join(",")).join(";") ?? "";
  useEffect(() => {
    if (!focus?.length || !size || !frame) return;
    const margin = Math.min(56, size.w * 0.12, size.h * 0.12);
    const current = viewRef.current;
    const screen = focus.map((point) => toScreen(point, current)).filter((p): p is [number, number] => p !== null);
    if (screen.every(([x, y]) => x >= margin && x <= size.w - margin && y >= margin && y <= size.h - margin)) return;
    const base = focus.map(project).filter((p): p is [number, number] => p !== null);
    if (!base.length) return;
    const xs = base.map((p) => p[0]), ys = base.map((p) => p[1]);
    const bw = Math.max(1, Math.max(...xs) - Math.min(...xs));
    const bh = Math.max(1, Math.max(...ys) - Math.min(...ys));
    const k = clamp(Math.min(current.k, (size.w - 2 * margin) / bw, (size.h - 2 * margin) / bh), 1, maxZoom);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    applyTransform({ k, x: size.w / 2 - k * cx, y: size.h / 2 - k * cy }, !reducedMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, frame]);

  const zoomBy = useCallback((factor: number) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior || !size) return;
    const anchor = pin ? toScreen(pin) : null;
    const inside = anchor && anchor[0] >= 0 && anchor[0] <= size.w && anchor[1] >= 0 && anchor[1] <= size.h;
    behavior.scaleBy(select(svg), factor, inside ? anchor : [size.w / 2, size.h / 2]);
  }, [pin, size, toScreen]);

  const nudge = useCallback((dx: number, dy: number) => {
    if (!onPin || !size) return;
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    const current = pin ? toScreen(pin) : null;
    if (!current) {
      const center = fromScreen(size.w / 2, size.h / 2);
      if (center) onPin(center);
      return;
    }
    let x = current[0] + dx;
    let y = current[1] + dy;
    const edge = Math.min(40, size.w * 0.1, size.h * 0.1);
    const overflowX = x < edge ? x - edge : x > size.w - edge ? x - (size.w - edge) : 0;
    const overflowY = y < edge ? y - edge : y > size.h - edge ? y - (size.h - edge) : 0;
    if ((overflowX || overflowY) && svg && behavior) {
      const before = viewRef.current;
      behavior.translateBy(select(svg), -overflowX / before.k, -overflowY / before.k);
      const after = viewRef.current;
      x += after.x - before.x;
      y += after.y - before.y;
    }
    x = clamp(x, 0, size.w);
    y = clamp(y, 0, size.h);
    const next = fromScreen(x, y);
    if (next) onPin(next);
  }, [onPin, pin, size, toScreen, fromScreen]);

  const resetView = useCallback(() => applyTransform({ k: 1, x: 0, y: 0 }, !reducedMotion), [applyTransform, reducedMotion]);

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
    if (!onPin || !start || start.id !== event.pointerId || pointersRef.current.size > 0) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8 || Date.now() - start.time > 600) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const at = fromScreen(event.clientX - rect.left, event.clientY - rect.top);
    if (at) onPin(at);
  }

  const land = useMemo(() => paths && (
    <>
      {paths.neighbors.map((d, i) => (
        <path key={i} d={d} style={{ fill: "var(--cf-near)", stroke: "var(--cf-near-line)" }} strokeWidth={0.7} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      ))}
      <path d={paths.country} style={{ fill: "var(--cf-land)", stroke: "var(--cf-line)" }} strokeWidth={1.3} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </>
  ), [paths]);

  const pinXY = pin ? toScreen(pin, view) : null;

  return (
    <div ref={boxRef} className={`relative h-full w-full overflow-hidden ${PALETTE}`} style={{ background: "var(--cf-sea)" }}>
      {size && (
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className={`block select-none outline-none ${onPin ? "cursor-crosshair" : "cursor-grab"}`}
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
                    style={{ fill: tone === "truth" ? "var(--cf-truth)" : "var(--cf-pin)", stroke: tone === "truth" ? "var(--success)" : "var(--primary)" }}
                    strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                ))}
                <path d={regionPaths.borders} fill="none" style={{ stroke: "var(--cf-region-line)" }} strokeWidth={0.9} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
              </g>
            )}
          </g>
          <g aria-hidden>
            {links.map((link) => {
              const a = toScreen(link.from, view);
              const b = toScreen(link.to, view);
              if (!a || !b) return null;
              return <line key={link.key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={link.tone ? TONE_FILL[link.tone] : "var(--foreground)"} strokeOpacity={0.75} strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" />;
            })}
            {rings.map((ring) => {
              const p = toScreen(ring.at, view);
              return p ? <circle key={ring.key} cx={p[0]} cy={p[1]} r={4.5} fill="var(--card)" stroke="var(--primary)" strokeWidth={2} /> : null;
            })}
            {markers.map((marker) => {
              const p = toScreen(marker.at, view);
              if (!p) return null;
              if (marker.kind === "numbered") return (
                <g key={marker.key} transform={`translate(${p[0]},${p[1]})`}>
                  <circle r={11} fill="var(--card)" stroke={TONE_FILL[marker.tone ?? "miss"]} strokeWidth={3.5} />
                  <text textAnchor="middle" dy="0.35em" fontSize={11} fontWeight={700} fill="var(--foreground)">{marker.n}</text>
                </g>
              );
              if (marker.kind === "capital") return (
                <g key={marker.key} transform={`translate(${p[0]},${p[1]})`}>
                  <path d="M0,-6.5 L1.9,-2 L6.6,-1.9 L2.9,1.1 L4.2,5.7 L0,3 L-4.2,5.7 L-2.9,1.1 L-6.6,-1.9 L-1.9,-2 Z" fill="var(--foreground)" stroke="var(--card)" strokeWidth={1.2} strokeLinejoin="round" />
                  {marker.label && <MapLabel x={p[0] > size.w - 110 ? -9 : 9} y={4} text={marker.label} muted anchor={p[0] > size.w - 110 ? "end" : "start"} />}
                </g>
              );
              return (
                <g key={marker.key} transform={`translate(${p[0]},${p[1]})`}>
                  <circle r={7.5} fill="var(--success)" stroke="var(--card)" strokeWidth={2.5} />
                  <circle r={2.5} fill="var(--card)" />
                  {marker.label && <MapLabel x={p[0] > size.w - 130 ? -11 : 11} y={p[1] < 28 ? 20 : -9} text={marker.label} anchor={p[0] > size.w - 130 ? "end" : "start"} />}
                </g>
              );
            })}
            {pinXY && (
              <g transform={`translate(${pinXY[0]},${pinXY[1]})`} className="pointer-events-none">
                <ellipse cx={0} cy={0} rx={4} ry={1.6} fill="var(--foreground)" opacity={0.3} />
                <path d="M0,0 C-1.6,-5 -9,-10.5 -9,-18 A9,9 0 1 1 9,-18 C9,-10.5 1.6,-5 0,0 Z" fill="var(--primary)" stroke="var(--card)" strokeWidth={2} strokeLinejoin="round" />
                <circle cx={0} cy={-18} r={3.2} fill="var(--card)" />
              </g>
            )}
            {focused && onPin && !pin && (
              <g transform={`translate(${size.w / 2},${size.h / 2})`} stroke="var(--primary)" strokeWidth={2} strokeLinecap="round">
                <line x1={-12} x2={-4} y1={0} y2={0} /><line x1={4} x2={12} y1={0} y2={0} />
                <line x1={0} x2={0} y1={-12} y2={-4} /><line x1={0} x2={0} y1={4} y2={12} />
              </g>
            )}
          </g>
        </svg>
      )}
      {focused && <div className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-inset ring-ring" aria-hidden />}
      <p id={instructionsId} className="sr-only">{t("cityfinder.map.instructions")}</p>
      <div className={`absolute bottom-2.5 right-2.5 z-10 flex overflow-hidden rounded-xl border border-border bg-card shadow-md ${frame?.controls === "bottom" ? "flex-row" : "flex-col"}`}>
        <ZoomButton label={t("cityfinder.zoomIn")} onClick={() => zoomBy(2)}><Plus className="h-5 w-5" aria-hidden /></ZoomButton>
        <div className={frame?.controls === "bottom" ? "w-px bg-border" : "h-px bg-border"} />
        <ZoomButton label={t("cityfinder.zoomOut")} onClick={() => zoomBy(0.5)}><Minus className="h-5 w-5" aria-hidden /></ZoomButton>
        <div className={frame?.controls === "bottom" ? "w-px bg-border" : "h-px bg-border"} />
        <ZoomButton label={t("cityfinder.zoomReset")} onClick={resetView}><Maximize className="h-[18px] w-[18px]" aria-hidden /></ZoomButton>
      </div>
    </div>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="flex h-11 w-11 items-center justify-center text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary active:bg-muted">
      {children}
    </button>
  );
}

/** Text with a halo in the page colour, readable over land, sea and borders. */
function MapLabel({ x, y, text, muted = false, anchor = "start" }: { x: number; y: number; text: string; muted?: boolean; anchor?: "start" | "end" }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={muted ? 11 : 13} fontWeight={muted ? 600 : 700} fill={muted ? "var(--muted-foreground)" : "var(--foreground)"}
      stroke="var(--background)" strokeWidth={3.5} strokeLinejoin="round" paintOrder="stroke" className="pointer-events-none">
      {text}
    </text>
  );
}

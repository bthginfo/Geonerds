"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import { Plus, Minus } from "lucide-react";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { geometryAreaScore, largestPolygonGeometry } from "@/lib/geometry";
import { useT } from "@/i18n/I18nProvider";
import { boundsVisible, fitView, MAP_H as H, MAP_W as W, MAX_ZOOM, useMapZoom, type Bounds } from "./viewport";
import { resolveTap, type TapDot, type TapLand } from "./tap-target";

/** The biggest landmass of a feature — avoids far-flung territories skewing
 *  a country's centroid / bounds (e.g. French Guiana, Alaska). */
function largestGeom(f: GeoJSON.Feature): GeoJSON.Feature | GeoJSON.Geometry {
  return (f.geometry && largestPolygonGeometry(f.geometry)) ?? f;
}

// Map id-less Natural Earth features onto the country they belong to.
const NAME_TO_CCN3: Record<string, string> = {
  Somaliland: "706", // Somalia
  "N. Cyprus": "196", // Cyprus
};

/** Fingertip probes around a tap, in px. */
const PROBES = [0, 45, 90, 135, 180, 225, 270, 315].flatMap((deg) => [6, 11].map((r) =>
  [Math.cos(deg * Math.PI / 180) * r, Math.sin(deg * Math.PI / 180) * r] as const));

/** Start view of a region: west/south/east/north, with an optional map centre for regions across the date line. */
export interface MapRegion { west: number; south: number; east: number; north: number; centerLng?: number }

export interface MapDot {
  ccn3: string;
  lat: number;
  lng: number;
  flag: string;
}

interface PreparedCountry {
  key: string;
  ccn3: string | null;
  d: string;
  cx: number;
  cy: number;
  /** Main landmass in map units. */
  bounds: Bounds;
  area: number;
}

export function WorldMap({
  onPick,
  found,
  flashCcn3,
  flashOk,
  flagByCcn3,
  dots = [],
  getFill,
  visibleSet,
  fitToCcn3,
  resetSignal = 0,
  region,
  focusCcn3,
  bottomInset = 0,
}: {
  /** Omit for a map that only illustrates (pan and zoom still work). */
  onPick?: (ccn3: string) => void;
  found: Set<string>;
  flashCcn3?: string | null;
  flashOk?: boolean;
  flagByCcn3: (ccn3: string) => string | undefined;
  dots?: MapDot[];
  /** Optional persistent fill class per country (used by the route game). */
  getFill?: (ccn3: string) => string | undefined;
  /** If set, only these countries are drawn (others hidden). */
  visibleSet?: Set<string>;
  /** If set, the map auto-zooms to fit these countries (e.g. route endpoints). */
  fitToCcn3?: string[];
  /** Changing it returns to the start view. */
  resetSignal?: number;
  /** Start view; the whole world when omitted. */
  region?: MapRegion;
  /** Brings this country into view when it is off screen or too small to see (e.g. a revealed answer). */
  focusCcn3?: string | null;
  /** Pixels at the bottom of the map covered by an overlay. */
  bottomInset?: number;
}) {
  const { locale } = useT();
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [zoomedIn, setZoomedIn] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const tapRef = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const pointersRef = useRef(new Set<number>());

  useEffect(() => {
    let active = true;
    loadCountries("50m")
      .then((loaded) => { if (active) setFeatures(loaded); })
      .catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [loadAttempt]);

  const centerLng = region?.centerLng ?? 0;
  const projection = useMemo<GeoProjection | null>(() => {
    if (!features) return null;
    const forFit = features.filter((f) => f.id && String(f.id) !== "010");
    return geoNaturalEarth1().rotate([-centerLng, 0]).fitExtent(
      [
        [4, 4],
        [W - 4, H - 4],
      ],
      { type: "FeatureCollection", features: forFit as unknown as GeoJSON.Feature[] }
    );
  }, [features, centerLng]);

  const home = useMemo<Bounds | null>(() => {
    if (!projection || !region) return null;
    const { west, south, east, north } = region;
    const span = (east - west + 360) % 360 || 360;
    const points: [number, number][] = [];
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
      const p = projection([((west + (span * i) / 8 + 540) % 360) - 180, south + ((north - south) * j) / 8]);
      if (p) points.push(p);
    }
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
  }, [projection, region]);

  const { view: t, viewRef, frame, frameRef, moveTo, zoomBy, goHome } = useMapZoom(svgRef, { initialScale: 1.35, home });

  const prepared = useMemo<PreparedCountry[]>(() => {
    if (!features || !projection) return [];
    const path = geoPath(projection);
    return features
      .filter((f) => String(f.id) !== "010") // drop Antarctica
      .map((f, i) => {
        const name = f.properties?.name ?? "";
        const ccn3 = f.id ? String(f.id) : NAME_TO_CCN3[name] ?? null;
        // Place the marker on the LARGEST landmass, not the averaged centroid of
        // all parts — otherwise far-flung territories (e.g. French Guiana) drag
        // the flag out into the ocean / onto a neighbour.
        const main = largestGeom(f as unknown as GeoJSON.Feature);
        const c = path.centroid(main);
        return {
          key: `${f.id ?? name}-${i}`,
          ccn3,
          d: path(f as unknown as GeoJSON.Feature) ?? "",
          cx: c[0],
          cy: c[1],
          bounds: path.bounds(main) as Bounds,
          area: geometryAreaScore(f.geometry),
        };
      });
  }, [features, projection]);

  // Largest part per country (flag placement, on-screen size, camera).
  const mainByCcn3 = useMemo(() => {
    const best = new Map<string, PreparedCountry>();
    for (const p of prepared) {
      if (!p.ccn3) continue;
      const cur = best.get(p.ccn3);
      if (!cur || p.area > cur.area) best.set(p.ccn3, p);
    }
    return best;
  }, [prepared]);

  const dotPos = useMemo(() => {
    const m = new Map<string, [number, number]>();
    if (!projection) return m;
    for (const d of dots) {
      const p = projection([d.lng, d.lat]);
      if (p) m.set(d.ccn3, [p[0], p[1]]);
    }
    return m;
  }, [dots, projection]);

  function posFor(ccn3: string): [number, number] | null {
    if (dotPos.has(ccn3)) return dotPos.get(ccn3)!;
    const c = mainByCcn3.get(ccn3);
    return c ? [c.cx, c.cy] : null;
  }

  useEffect(() => {
    if (resetSignal !== 0) goHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  // Auto-zoom to fit a set of countries (e.g. the two endpoints of a route).
  const fitKey = fitToCcn3?.join(",") ?? "";
  const fittedRef = useRef(false);
  const ready = frame !== null;
  useEffect(() => {
    if (!fitKey || !frameRef.current) return;
    const ids = fitKey.split(",");
    const boxes = ids.flatMap((ccn3, i) => {
      const c = mainByCcn3.get(ccn3);
      // Passing through Russia must not shrink a European route to a world map.
      const passing = i > 0 && i < ids.length - 1;
      return c && !(passing && c.bounds[1][0] - c.bounds[0][0] > 110) ? [c.bounds] : [];
    });
    if (!boxes.length) return;
    const bounds: Bounds = [
      [Math.min(...boxes.map((b) => b[0][0])), Math.min(...boxes.map((b) => b[0][1]))],
      [Math.max(...boxes.map((b) => b[1][0])), Math.max(...boxes.map((b) => b[1][1]))],
    ];
    moveTo(fitView(bounds, frameRef.current), fittedRef.current);
    fittedRef.current = true;
  }, [fitKey, mainByCcn3, ready, frameRef, moveTo]);

  useEffect(() => {
    const currentFrame = frameRef.current;
    if (!focusCcn3 || !currentFrame) return;
    const main = mainByCcn3.get(focusCcn3);
    const dot = dotPos.get(focusCcn3);
    // Scattered island states are marked by their dot, which can be far from the largest island (Kiribati).
    const atDot = dot && (!main || Math.hypot(main.cx - dot[0], main.cy - dot[1]) > 3);
    const bounds: Bounds | null = atDot ? [dot, dot] : main?.bounds ?? null;
    if (!bounds) return;
    const [[x0, y0], [x1, y1]] = bounds;
    const px = viewRef.current.k * currentFrame.unit;
    const usable = { ...currentFrame, box: [currentFrame.box[0], [currentFrame.box[1][0], currentFrame.box[1][1] - bottomInset / currentFrame.unit]] as Bounds };
    const size = Math.max(x1 - x0, y1 - y0);
    if (boundsVisible(bounds, viewRef.current, usable, 24) && size * px >= 20) return;
    // Keep surroundings visible: at most the current zoom, but large enough to recognise the country.
    const wanted = 44 / Math.max(0.2, size) / currentFrame.unit;
    const fit = fitView(bounds, usable, { padding: 0.7, maxK: MAX_ZOOM });
    const k = Math.min(fit.k, Math.max(1.35, viewRef.current.k, Math.min(wanted, 12 / currentFrame.unit)));
    moveTo({ k, x: W / 2 - (k * (x0 + x1)) / 2, y: H / 2 - bottomInset / currentFrame.unit / 2 - (k * (y0 + y1)) / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusCcn3, mainByCcn3, dotPos]);

  useEffect(() => {
    if (!zoomedIn) return;
    const timer = setTimeout(() => setZoomedIn(0), 2200);
    return () => clearTimeout(timer);
  }, [zoomedIn]);

  useEffect(() => {
    const release = (event: PointerEvent) => { pointersRef.current.delete(event.pointerId); };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointersRef.current.add(e.pointerId);
    // A second finger is a pinch, never a tap.
    tapRef.current = pointersRef.current.size === 1 ? { x: e.clientX, y: e.clientY, time: Date.now(), id: e.pointerId } : null;
  }

  function onPointerUp(e: React.PointerEvent) {
    pointersRef.current.delete(e.pointerId);
    const start = tapRef.current;
    tapRef.current = null;
    const svg = svgRef.current;
    const currentFrame = frameRef.current;
    if (!onPick || !svg || !currentFrame || !start || start.id !== e.pointerId || pointersRef.current.size > 0) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10 || Date.now() - start.time > 600) return;
    const { k, x, y } = viewRef.current;
    const { unit, box } = currentFrame;
    const rect = svg.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const landAt = (cx: number, cy: number): TapLand | null => {
      const el = document.elementFromPoint(cx, cy);
      const ccn3 = el && svg.contains(el) ? el.getAttribute("data-ccn3") : null;
      if (!ccn3) return null;
      const main = mainByCcn3.get(ccn3);
      const size = main ? Math.sqrt((main.bounds[1][0] - main.bounds[0][0]) * (main.bounds[1][1] - main.bounds[0][1])) * k * unit : 0;
      return { ccn3, size };
    };
    const around = new Map<string, TapLand>();
    for (const [dx, dy] of PROBES) {
      const land = landAt(e.clientX + dx, e.clientY + dy);
      if (land) around.set(land.ccn3, land);
    }
    const near: TapDot[] = [];
    for (const [ccn3, p] of dotPos) {
      if (found.has(ccn3)) continue;
      const dx = (p[0] * k + x - box[0][0]) * unit, dy = (p[1] * k + y - box[0][1]) * unit;
      const distance = Math.hypot(dx - px, dy - py);
      if (distance <= 60) near.push({ ccn3, distance, x: dx, y: dy });
    }
    const result = resolveTap({
      dots: near, dotRadius: dotPx, direct: landAt(e.clientX, e.clientY), around: [...around.values()],
      touch: e.pointerType !== "mouse", canZoom: k < MAX_ZOOM * 0.98,
    });
    if (result.kind === "pick") { setZoomedIn(0); onPick(result.ccn3); }
    else if (result.kind === "zoom") {
      setZoomedIn((n) => n + 1);
      zoomBy(result.factor, [px / unit + box[0][0], py / unit + box[0][1]]);
    }
  }

  // Sizes are screen pixels: one map unit is under half a pixel on a phone.
  const unitPx = (frame?.unit ?? 1) * t.k;
  const dotPx = Math.min(12, 3.2 + unitPx * 0.9);
  const markerW = Math.min(30, 17 + unitPx * 2) / unitPx;
  const markerH = (markerW * 3) / 4;
  const dotR = dotPx / unitPx;

  const land = useMemo(() => prepared.map((c) => {
    if (visibleSet && (!c.ccn3 || !visibleSet.has(c.ccn3))) return null;
    const isFound = c.ccn3 ? found.has(c.ccn3) : false;
    const isFlash = c.ccn3 != null && flashCcn3 === c.ccn3;
    let cls = c.ccn3 && onPick ? "fill-muted-foreground/15 hover:fill-primary/30" : "fill-muted-foreground/15";
    if (isFound) cls = "fill-success/40";
    const custom = c.ccn3 ? getFill?.(c.ccn3) : undefined;
    if (custom) cls = custom;
    if (isFlash) cls = flashOk ? "fill-success/60" : "fill-danger/60";
    return (
      <path
        key={c.key}
        data-ccn3={c.ccn3 ?? undefined}
        d={c.d}
        className={`${cls} stroke-slate-400/80 transition-colors dark:stroke-slate-500/70`}
        strokeWidth={0.7}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    );
  // Handlers and fills arrive as inline functions; panning re-renders only this component, so they stay stable then.
  }), [prepared, visibleSet, found, flashCcn3, flashOk, getFill, onPick]);

  return (
    <>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 h-full w-full touch-none select-none"
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={(event) => { pointersRef.current.delete(event.pointerId); tapRef.current = null; }}
        role="application"
        aria-label={locale === "de" ? "Weltkarte" : "World map"}
      >
        <rect x={0} y={0} width={W} height={H} className="fill-transparent" />
        <g transform={`translate(${t.x},${t.y}) scale(${t.k})`}>
          {land}

          {/* Clickable dots for tiny states (so Maldives, Monaco, etc. are findable). */}
          {dots.map((d) => {
            if (found.has(d.ccn3)) return null;
            const p = dotPos.get(d.ccn3);
            if (!p) return null;
            const isFlash = flashCcn3 === d.ccn3;
            return (
              <g key={`dot-${d.ccn3}`}>
                {unitPx > 1.2 && <circle
                  cx={p[0]}
                  cy={p[1]}
                  r={dotR * 1.9}
                  className="pointer-events-none fill-none stroke-rose-500/40"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                  vectorEffect="non-scaling-stroke"
                />}
                <circle
                  cx={p[0]}
                  cy={p[1]}
                  r={dotR}
                  pointerEvents="none"
                  className={
                    isFlash
                      ? flashOk
                        ? "fill-success stroke-white"
                        : "fill-danger stroke-white"
                      : "fill-rose-500/90 stroke-white"
                  }
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}

          {/* Flags pinned on found countries. */}
          {[...found].map((ccn3) => {
            const code = flagByCcn3(ccn3);
            const p = posFor(ccn3);
            if (!code || !p) return null;
            return (
              <image
                key={`f-${ccn3}`}
                href={`/flags-true/${code}.svg`}
                x={p[0] - markerW / 2}
                y={p[1] - markerH / 2}
                width={markerW}
                height={markerH}
                preserveAspectRatio="xMidYMid meet"
                style={{ pointerEvents: "none" }}
              />
            );
          })}
        </g>
      </svg>

      {loadFailed && <div role="alert" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-card/95 p-4 text-center text-sm">
        <p>{locale === "de" ? "Die Karte konnte nicht geladen werden." : "The map could not be loaded."}</p>
        <button type="button" onClick={() => { setLoadFailed(false); setLoadAttempt((attempt) => attempt + 1); }}
          className="min-h-11 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2 font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          {locale === "de" ? "Erneut versuchen" : "Try again"}
        </button>
      </div>}

      <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-3 top-6 z-10 flex justify-center">
        {zoomedIn > 0 && <span className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-semibold text-background shadow-md">
          {locale === "de" ? "Herangezoomt – jetzt genau antippen" : "Zoomed in – now tap the exact spot"}
        </span>}
      </div>

      <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-xl border border-border bg-card/90 shadow-md backdrop-blur">
        <button
          type="button"
          onClick={() => zoomBy(2)}
          aria-label={locale === "de" ? "Vergrößern" : "Zoom in"}
          className="flex h-11 w-11 items-center justify-center text-foreground hover:bg-muted active:scale-95"
        >
          <Plus className="h-5 w-5" />
        </button>
        <div className="h-px bg-border" />
        <button
          type="button"
          onClick={() => zoomBy(0.5)}
          aria-label={locale === "de" ? "Verkleinern" : "Zoom out"}
          className="flex h-11 w-11 items-center justify-center text-foreground hover:bg-muted active:scale-95"
        >
          <Minus className="h-5 w-5" />
        </button>
      </div>
    </>
  );
}

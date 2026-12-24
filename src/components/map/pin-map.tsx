"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import { Plus, Minus, Crosshair, Loader2, RotateCcw } from "lucide-react";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { useT } from "@/i18n/I18nProvider";
import { boundsVisible, fitView, MAP_H as H, MAP_W as W, useMapZoom, type Bounds } from "./viewport";

// Antarctica hangs below the fitted world; allow panning down to it.
const EXTENT: Bounds = [[-16, -16], [W + 16, H + 130]];

type LngLat = [number, number];

export function PinMap({
  onPin,
  userPin,
  target,
  locked = false,
  resetSignal = 0,
  focus = null,
  focusZoom = 5,
  initialScale = 1.35,
  controls = true,
  fitPoints = null,
  targetLabel,
  lineLabel,
  bottomInset = 0,
}: {
  onPin: (lng: number, lat: number) => void;
  userPin?: LngLat | null;
  target?: LngLat | null;
  locked?: boolean;
  resetSignal?: number;
  /** When set, the map centres/zooms on this point (e.g. to show a peak's region). */
  focus?: LngLat | null;
  focusZoom?: number;
  /** Initial/reset zoom. Use 1 for a neutral whole-world view. */
  initialScale?: number;
  controls?: boolean;
  /** Keeps all of these points in view, e.g. the pin and the answer after a guess. */
  fitPoints?: LngLat[] | null;
  targetLabel?: string;
  /** Written next to the line between pin and answer. */
  lineLabel?: string;
  /** Pixels at the bottom of the map covered by an overlay. */
  bottomInset?: number;
}) {
  const { locale } = useT();
  const instructionsId = useId();
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const { view: t, viewRef, frame, frameRef, moveTo, zoomBy, panBy, goHome } = useMapZoom(svgRef, { initialScale, translateExtent: EXTENT });
  const tapRef = useRef<{ x: number; y: number; time: number; pointerId: number } | null>(null);
  const pointersRef = useRef(new Set<number>());

  useEffect(() => {
    const release = (event: PointerEvent) => { pointersRef.current.delete(event.pointerId); tapRef.current = null; };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    loadCountries("50m").then((countries) => {
      if (!active) return;
      if (!countries.length) { setLoadFailed(true); return; }
      setFeatures(countries);
    }).catch(() => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [loadAttempt]);

  const { paths, projection } = useMemo(() => {
    if (!features) return { paths: [] as string[], projection: null as GeoProjection | null };
    const visible = features.filter((f) => String(f.id) !== "010");
    const proj = geoNaturalEarth1().fitExtent(
      [
        [4, 4],
        [W - 4, H - 4],
      ],
      { type: "FeatureCollection", features: visible as unknown as GeoJSON.Feature[] }
    );
    const path = geoPath(proj);
    // Everything is drawn, Antarctica included: the South Pole is one of the places.
    return { paths: features.map((f) => path(f as unknown as GeoJSON.Feature) ?? ""), projection: proj };
  }, [features]);

  useEffect(() => {
    if (resetSignal !== 0) goHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  // Centre/zoom on a focus point (e.g. a peak's region) when its coordinates change.
  const ready = frame !== null;
  useEffect(() => {
    const p = focus && ready && projection?.(focus);
    if (!p) return;
    moveTo({ k: focusZoom, x: W / 2 - focusZoom * p[0], y: H / 2 - focusZoom * p[1] }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.[0], focus?.[1], focusZoom, projection, ready]);

  const fitKey = fitPoints?.map((point) => point.join(",")).join(";") ?? "";
  useEffect(() => {
    const current = frameRef.current;
    if (!fitPoints?.length || !projection || !current) return;
    const points = fitPoints.map((point) => projection(point)).filter((p): p is [number, number] => p !== null);
    if (!points.length) return;
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const bounds: Bounds = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
    const covered = bottomInset / current.unit;
    const usable = { ...current, box: [current.box[0], [current.box[1][0], current.box[1][1] - covered]] as Bounds };
    // Leave a view alone that already shows both points clearly apart.
    const apart = Math.hypot(bounds[1][0] - bounds[0][0], bounds[1][1] - bounds[0][1]) * viewRef.current.k * current.unit;
    if (boundsVisible(bounds, viewRef.current, usable, 48) && apart > 40) return;
    // Close guesses still need enough coastline around them to be recognisable.
    const fit = fitView(bounds, usable, { padding: 0.6, maxK: Math.max(viewRef.current.k, 5 / current.unit) });
    moveTo({ ...fit, y: fit.y - covered / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, projection]);

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointersRef.current.add(e.pointerId);
    tapRef.current = pointersRef.current.size === 1 ? { x: e.clientX, y: e.clientY, time: Date.now(), pointerId: e.pointerId } : null;
  }
  function onPointerUp(e: React.PointerEvent) {
    pointersRef.current.delete(e.pointerId);
    const start = tapRef.current;
    tapRef.current = null;
    if (!start || start.pointerId !== e.pointerId || pointersRef.current.size > 0 || locked) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 || Date.now() - start.time > 500) return;
    const svg = svgRef.current;
    const g = gRef.current;
    const proj = projection;
    if (!svg || !g || !proj) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = g.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    const geo = proj.invert?.([local.x, local.y]);
    if (geo && geo.every(Number.isFinite) && Math.abs(geo[0]) <= 180 && Math.abs(geo[1]) <= 90) onPin(geo[0], geo[1]);
  }

  function pinAtCenter() {
    if (locked || !projection) return;
    const geo = projection.invert?.([(W / 2 - t.x) / t.k, (H / 2 - t.y) / t.k]);
    if (geo && geo.every(Number.isFinite) && Math.abs(geo[0]) <= 180 && Math.abs(geo[1]) <= 90) onPin(geo[0], geo[1]);
  }

  function handleKey(event: React.KeyboardEvent<SVGSVGElement>) {
    if (!features || loadFailed) return;
    const directions: Record<string, [number, number]> = { ArrowLeft: [40 / t.k, 0], ArrowRight: [-40 / t.k, 0], ArrowUp: [0, 40 / t.k], ArrowDown: [0, -40 / t.k] };
    if (directions[event.key]) {
      event.preventDefault();
      panBy(...directions[event.key]);
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault(); zoomBy(event.key === "-" ? 0.5 : 2);
    } else if (event.key === "Enter" && !locked) {
      event.preventDefault(); pinAtCenter();
    }
  }

  const land = useMemo(() => paths.map((d, i) => (
    <path
      key={i}
      d={d}
      className="map-land map-border"
      strokeWidth={0.7}
      vectorEffect="non-scaling-stroke"
    />
  )), [paths]);
  const userXY = projection && userPin ? projection(userPin) : null;
  const targetXY = projection && target ? projection(target) : null;
  // Markers keep their size on screen; one map unit is under half a pixel on a phone.
  const px = 1 / ((frame?.unit ?? 1) * t.k);
  const flat = Boolean(targetXY && userXY && Math.hypot(targetXY[0] - userXY[0], targetXY[1] - userXY[1]) < 70 * px);

  return (
    <>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 h-full w-full touch-none select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/60"
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={(event) => { pointersRef.current.delete(event.pointerId); tapRef.current = null; }}
        onKeyDown={handleKey}
        tabIndex={0}
        role="application"
        aria-label={locale === "de" ? "Interaktive Weltkarte" : "Interactive world map"}
        aria-describedby={instructionsId}
      >
        <rect x={0} y={0} width={W} height={H} className="fill-transparent" />
        <g ref={gRef} transform={`translate(${t.x},${t.y}) scale(${t.k})`}>
          {land}

          {targetXY && userXY && (
            <line
              x1={userXY[0]}
              y1={userXY[1]}
              x2={targetXY[0]}
              y2={targetXY[1]}
              className="stroke-foreground/70"
              strokeWidth={2.5} strokeDasharray="2 7" strokeLinecap="round" vectorEffect="non-scaling-stroke"
            />
          )}
          {targetXY && (
            <g transform={`translate(${targetXY[0]},${targetXY[1]}) scale(${px})`} className="pointer-events-none">
              <circle r={15} className="fill-success/25" />
              <circle r={7} className="fill-success stroke-white" strokeWidth={2.5} />
              {targetLabel && <text y={-22} textAnchor="middle" className="fill-foreground stroke-background font-display text-[17px] font-bold" strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">{targetLabel}</text>}
            </g>
          )}
          {userXY && (
            <g transform={`translate(${userXY[0]},${userXY[1]}) scale(${px})`} className="pointer-events-none">
              <ellipse cx={0} cy={1} rx={6} ry={2.4} className="fill-black/30" />
              <g key={userXY.join()} className="pin-drop">
                <path d="M0 0C-3-9-13-14-13-25a13 13 0 0 1 26 0C13-14 3-9 0 0Z" className="fill-primary stroke-white" strokeWidth={2.2} />
                <circle cx={0} cy={-25} r={4.6} fill="white" />
              </g>
            </g>
          )}
          {targetXY && userXY && lineLabel && !flat && (
            <g transform={`translate(${(targetXY[0] + userXY[0]) / 2},${(targetXY[1] + userXY[1]) / 2}) scale(${px})`} className="pointer-events-none">
              <rect x={-(lineLabel.length * 4.1 + 10)} y={-13} width={lineLabel.length * 8.2 + 20} height={26} rx={13} className="fill-foreground" />
              <text dy="0.36em" textAnchor="middle" className="fill-background text-[13px] font-bold tabular-nums">{lineLabel}</text>
            </g>
          )}
        </g>
      </svg>
      {/* Marks where "pin at centre" lands; gone once a pin is set, so the two are never confused. */}
      {!locked && features && !userPin && <Plus className="pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 text-foreground/35" aria-hidden />}

      <p id={instructionsId} className="sr-only">{locale === "de" ? "Verschiebe die Karte mit den Pfeiltasten, zoome mit Plus und Minus. Mit Enter setzt du den Pin in die Kartenmitte." : "Pan with arrow keys, zoom with plus and minus. Press Enter to place your pin at the center of the map."}</p>
      {(!features || loadFailed) && <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/95 p-5"><div className="max-w-xs text-center" role={loadFailed ? "alert" : "status"}>{loadFailed ? <><p className="text-sm leading-relaxed">{locale === "de" ? "Die Karte konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut." : "The map could not load. Check your connection and try again."}</p><button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><RotateCcw className="h-4 w-4" aria-hidden />{locale === "de" ? "Erneut versuchen" : "Try again"}</button></> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{locale === "de" ? "Karte wird geladen…" : "Loading map…"}</p>}</div></div>}

      {controls && <div style={{ bottom: bottomInset + 12 }} className="pin-map-controls absolute right-3 z-10 flex flex-col overflow-hidden rounded-xl border border-border bg-card/90 shadow-md backdrop-blur">
        <button type="button" onClick={() => zoomBy(2)} disabled={!features} aria-label={locale === "de" ? "Vergrößern" : "Zoom in"} className="flex h-11 w-11 items-center justify-center hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary active:scale-95 disabled:opacity-40">
          <Plus className="h-5 w-5" />
        </button>
        <div className="h-px bg-border" />
        <button type="button" onClick={() => zoomBy(0.5)} disabled={!features} aria-label={locale === "de" ? "Verkleinern" : "Zoom out"} className="flex h-11 w-11 items-center justify-center hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary active:scale-95 disabled:opacity-40">
          <Minus className="h-5 w-5" />
        </button>
        {!locked && <><div className="h-px bg-border" /><button type="button" onClick={pinAtCenter} disabled={!features} aria-label={locale === "de" ? "Pin in die Kartenmitte setzen" : "Place pin at map center"} title={locale === "de" ? "Pin in die Kartenmitte setzen" : "Place pin at map center"} className="flex h-11 w-11 items-center justify-center text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary active:scale-95 disabled:opacity-40"><Crosshair className="h-5 w-5" aria-hidden /></button></>}
      </div>}
    </>
  );
}

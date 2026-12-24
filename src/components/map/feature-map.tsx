"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geoBounds, geoDistance, geoMercator, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Plus, Minus, RotateCcw } from "lucide-react";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";

const W = 440;
const H = 320;

/** Opening zoom: filling the frame with a lake hides every coast and border a player could place it by. */
const OPENING = { river: { scale: 0.7, km: 1100 }, lake: { scale: 0.3, km: 1500 } } as const;

function openingView(geometry: GeoJSON.Geometry, kind: "river" | "lake") {
  const [southWest, northEast] = geoBounds({ type: "Feature", properties: {}, geometry } as GeoJSON.Feature);
  const km = geoDistance(southWest, northEast) * 6371;
  const scale = Math.max(0.05, Math.min(OPENING[kind].scale, km / OPENING[kind].km));
  return zoomIdentity.translate((W * (1 - scale)) / 2, (H * (1 - scale)) / 2).scale(scale);
}

/** Shows a single river/lake highlighted, fitted into view with country context.
 *  Opens with its surroundings in view; the user can pan and zoom. */
export function FeatureMap({
  geometry,
  kind,
  className,
}: {
  geometry: GeoJSON.Geometry;
  kind: "river" | "lake";
  className?: string;
}) {
  const { locale } = useT();
  const de = locale === "de";
  const [countries, setCountries] = useState<CountryFeature[] | null>(null);
  const [t, setT] = useState({ k: 1, x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  useEffect(() => {
    // The river or lake itself is drawn without the country layer too.
    loadCountries("50m").then(setCountries).catch(() => undefined);
  }, []);

  const { countryPaths, featurePath } = useMemo(() => {
    const feat: GeoJSON.Feature = { type: "Feature", properties: {}, geometry };
    const pad = 36;
    const projection = geoMercator().fitExtent(
      [
        [pad, pad],
        [W - pad, H - pad],
      ],
      feat
    );
    const path = geoPath(projection);
    const cps = (countries ?? [])
      .filter((f) => String(f.id) !== "010")
      .map((f) => path(f as unknown as GeoJSON.Feature) ?? "");
    return { countryPaths: cps, featurePath: path(feat) ?? "" };
  }, [geometry, countries]);

  // Pan + zoom (wheel / pinch / drag). Min scale < 1 so you can zoom OUT to see
  // where the feature sits in the wider region.
  useEffect(() => {
    if (!svgRef.current) return;
    const sel = select(svgRef.current);
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.04, 12])
      .translateExtent([
        [-W * 12, -H * 12],
        [W * 13, H * 13],
      ])
      .on("zoom", (e) => setT({ k: e.transform.k, x: e.transform.x, y: e.transform.y }));
    zoomRef.current = z;
    sel.call(z);
    sel.on("dblclick.zoom", null);
    return () => {
      sel.on(".zoom", null);
    };
  }, []);

  // Reset the view whenever a new feature is shown.
  useEffect(() => {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).call(zoomRef.current.transform, openingView(geometry, kind));
  }, [geometry, kind]);

  function zoomBy(factor: number) {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).call(zoomRef.current.scaleBy, factor);
  }
  function reset() {
    if (!svgRef.current || !zoomRef.current) return;
    select(svgRef.current).call(zoomRef.current.transform, openingView(geometry, kind));
  }

  const strokeScale = 1 / t.k;

  return (
    <div className={cn("relative h-full w-full", className)}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="h-full w-full touch-none select-none overflow-visible"
        style={{ touchAction: "none" }}
        role="img"
        aria-label={de ? "Karte mit markiertem Gewässer" : "Map with the highlighted water"}
      >
        {/* Larger than the view box: the frame can be taller or wider than the drawing. */}
        <rect x={-W * 4} y={-H * 4} width={W * 9} height={H * 9} style={{ fill: "var(--map-sea)" }} />
        <g transform={`translate(${t.x},${t.y}) scale(${t.k})`}>
          {countryPaths.map((d, i) => (
            <path
              key={i}
              d={d}
              className="map-land map-border"
              style={{ strokeWidth: 0.8 * strokeScale }}
            />
          ))}
          {kind === "lake" ? (
            <path d={featurePath} className="fill-primary stroke-primary" style={{ strokeWidth: 1 * strokeScale }} />
          ) : (
            <path
              d={featurePath}
              fill="none"
              className="stroke-primary"
              style={{ strokeWidth: 2.5 * strokeScale, strokeLinejoin: "round", strokeLinecap: "round" }}
            />
          )}
          {t.k < 0.12 && <circle cx={W / 2} cy={H / 2} r={26 * strokeScale} fill="none" className="stroke-primary" style={{ strokeWidth: 2.5 * strokeScale }} strokeDasharray={`${5 * strokeScale} ${5 * strokeScale}`} />}
        </g>
      </svg>

      <div className="absolute bottom-2 right-2 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => zoomBy(1.5)}
          aria-label={de ? "Vergrößern" : "Zoom in"}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card/90 text-foreground shadow backdrop-blur hover:bg-card"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(1 / 1.5)}
          aria-label={de ? "Verkleinern" : "Zoom out"}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card/90 text-foreground shadow backdrop-blur hover:bg-card"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={reset}
          aria-label={de ? "Ansicht zurücksetzen" : "Reset view"}
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card/90 text-foreground shadow backdrop-blur hover:bg-card"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

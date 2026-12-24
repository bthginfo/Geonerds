"use client";

import { useId, useMemo } from "react";
import { geoCentroid, geoMercator, geoPath } from "d3-geo";
import type { CountryFeature } from "@/lib/geo";
import { prepareOutlineGeometry } from "@/lib/geometry";
import { cn } from "@/lib/utils";

export function CountrySilhouette({
  feature,
  size = 280,
  className,
  fillClassName = "fill-foreground",
  flag,
  label = "Country outline",
}: {
  feature: CountryFeature;
  size?: number;
  className?: string;
  fillClassName?: string;
  /** Paints the shape with this flag instead of one colour. */
  flag?: string;
  label?: string;
}) {
  const clipId = useId();
  const { d, bounds } = useMemo(() => {
    const geometry = prepareOutlineGeometry(feature.geometry);
    const shape: GeoJSON.Feature = { type: "Feature", properties: {}, geometry };
    const pad = size * 0.04;
    // Centring the longitude keeps dateline countries upright and compact.
    const [longitude] = geoCentroid(shape);
    const projection = geoMercator()
      .rotate([-longitude, 0])
      .fitExtent(
        [
          [pad, pad],
          [size - pad, size - pad],
        ],
        shape
      );
    const path = geoPath(projection);
    return { d: path(shape) ?? "", bounds: path.bounds(shape) };
  }, [feature, size]);
  const [[x0, y0], [x1, y1]] = bounds;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={cn("h-full w-full", className)}
      role="img"
      aria-label={label}
    >
      {flag && (
        <>
          <clipPath id={clipId}><path d={d} /></clipPath>
          <image href={`/flags-true/${flag}.svg`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} className="prompt-in" />
        </>
      )}
      <path
        d={d}
        className={cn(flag ? "fill-transparent stroke-foreground/70" : fillClassName, !flag && "drop-shadow-sm")}
        stroke="currentColor"
        strokeWidth={flag ? 1.2 : 0.65}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

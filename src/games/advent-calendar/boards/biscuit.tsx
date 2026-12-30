"use client";

import { useId, useMemo } from "react";
import { geoBounds, geoMercator, geoPath } from "d3-geo";
import { createSeededRandom } from "@/lib/random";
import { MapWait, shapeOf, useShapes } from "./kit";

const PEARLS = ["#e8434d", "#ffd84d", "#fff", "#5cc4e8", "#6fce7c"], SIZE = 280;

type Ring = [number, number][];
const span = (ring: GeoJSON.Position[]) => { let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity, sum = 0; ring.forEach(([lng, lat], i) => { west = Math.min(west, lng); east = Math.max(east, lng); south = Math.min(south, lat); north = Math.max(north, lat); const [a, b] = ring[(i + 1) % ring.length]; sum += (a - lng) * (b + lat); }); return { west, east, south, north, size: Math.abs(sum) }; };
/** The country itself, without specks and without parts on the other side of an ocean. */
function mainland(shape: GeoJSON.Feature, smallest = 0.006): GeoJSON.Feature {
  if (shape.geometry.type !== "MultiPolygon") return shape;
  const parts = shape.geometry.coordinates.map((part) => ({ part, ...span(part[0]) })), main = parts.reduce((best, part) => (part.size > best.size ? part : best)), reach = Math.max(main.east - main.west, main.north - main.south) * 0.25, only = String(shape.id) === "840";
  const near = parts.filter((part) => part === main || (!only && part.size > main.size * smallest && Math.max(part.west - main.east, main.west - part.east) < reach && Math.max(part.south - main.north, main.south - part.north) < reach));
  return { ...shape, geometry: { type: "MultiPolygon", coordinates: near.map(({ part }) => part) } };
}
/** Fjords do not survive the oven: points close together are dropped and corners rounded. */
function doughy(shape: GeoJSON.Feature): string {
  const country = mainland(shape), [[west], [east]] = geoBounds(country), middle = west <= east ? (west + east) / 2 : (west + east + 360) / 2;
  const projection = geoMercator().rotate([-middle, 0]).fitExtent([[8, 8], [SIZE - 8, SIZE - 8]], country), polygons = country.geometry.type === "MultiPolygon" ? country.geometry.coordinates : country.geometry.type === "Polygon" ? [country.geometry.coordinates] : [];
  return polygons.map(([outer]) => {
    const ring: Ring = [];
    for (const position of outer) { const at = projection(position as [number, number])!, last = ring.at(-1); if (!last || Math.hypot(at[0] - last[0], at[1] - last[1]) > 3.2) ring.push(at); }
    if (ring.length > 1 && Math.hypot(ring[0][0] - ring.at(-1)![0], ring[0][1] - ring.at(-1)![1]) < 3.2) ring.pop();
    if (ring.length < 3) return "";
    const half = (a: [number, number], b: [number, number]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
    return `M${half(ring.at(-1)!, ring[0])}${ring.map((at, i) => `Q${at[0].toFixed(1)} ${at[1].toFixed(1)} ${half(at, ring[(i + 1) % ring.length])}`).join("")}Z`;
  }).join("");
}

/** The outline of a country as gingerbread, with a line of icing and sugar pearls. */
export function Biscuit({ cca3, className }: { cca3: string; className?: string }) {
  const id = useId(), { shapes, failed, retry } = useShapes(), d = useMemo(() => { const shape = shapes && shapeOf(shapes, cca3); return shape ? doughy(shape as unknown as GeoJSON.Feature) : ""; }, [shapes, cca3]);
  const pearls = useMemo(() => { const random = createSeededRandom(`biscuit:${cca3}`); return Array.from({ length: 46 }, (_, i) => ({ x: 18 + random() * 244, y: 18 + random() * 244, r: 2.6 + random() * 1.8, color: PEARLS[i % PEARLS.length] })); }, [cca3]);
  if (!d) return <div className={className} style={{ display: "grid", placeItems: "center" }}><MapWait failed={failed} retry={retry} /></div>;
  return <svg viewBox="-6 -6 292 298" aria-hidden className={className}>
    <clipPath id={id}><path d={d} /></clipPath>
    <path d={d} transform="translate(0 9)" fill="#3d1c0a" stroke="#3d1c0a" strokeWidth={7} strokeLinejoin="round" opacity={0.35} />
    <path d={d} transform="translate(0 5)" fill="#7c4119" stroke="#7c4119" strokeWidth={6} strokeLinejoin="round" />
    <path d={d} fill="#b36d31" stroke="#b36d31" strokeWidth={6} strokeLinejoin="round" />
    <g clipPath={`url(#${id})`}>
      {pearls.map((pearl, i) => <g key={i}><circle cx={pearl.x} cy={pearl.y + 1} r={pearl.r} fill="#7c4119" opacity={0.6} /><circle cx={pearl.x} cy={pearl.y} r={pearl.r} fill={pearl.color} /></g>)}
      <path d={d} fill="none" stroke="#fffaf0" strokeWidth={17} strokeLinejoin="round" /><path d={d} fill="none" stroke="#b36d31" strokeWidth={11} strokeLinejoin="round" /><path d={d} fill="none" stroke="#c98545" strokeWidth={4} strokeLinejoin="round" />
    </g>
  </svg>;
}

/** Rolled-out dough in the shape of the map, with one country cut out. */
export function Dough({ cca3 }: { cca3: string }) {
  const { shapes, all, failed, retry } = useShapes(), id = useId();
  const drawn = useMemo(() => {
    const target = shapes && shapeOf(shapes, cca3); if (!target) return null;
    const W = 400, H = 320, shape = target as unknown as GeoJSON.Feature, [[west], [east]] = geoBounds(shape), middle = west <= east ? (west + east) / 2 : (west + east + 360) / 2;
    // The main part of the country counts: islands far away would make everything tiny.
    const projection = geoMercator().rotate([-middle, 0]).fitExtent([[W * 0.27, H * 0.24], [W * 0.73, H * 0.76]], mainland(shape, 0.12)).clipExtent([[-W, -H], [W * 2, H * 2]]), path = geoPath(projection);
    return { hole: path(shape) ?? "", rest: all.filter((other) => other !== target && String(other.id) !== String(target.id) && String(other.id) !== "010").map((other) => path(other as unknown as GeoJSON.Feature) ?? "").filter(Boolean) };
  }, [shapes, all, cca3]);
  if (!drawn) return <div className="absolute inset-0 grid place-items-center bg-[#23356f]"><MapWait failed={failed} retry={retry} /></div>;
  return <svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full bg-[#2b4483]" aria-hidden>
    <defs><clipPath id={id}><path d={drawn.hole} /></clipPath></defs>
    {FLOUR.map((dot, i) => <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} fill="#fff" opacity={dot.o} />)}
    <g transform="translate(0 4)" fill="#9c7437">{drawn.rest.map((d, i) => <path key={i} d={d} />)}</g>
    <g fill="#f4dca6" stroke="#c79a55" strokeWidth={1.4} strokeLinejoin="round">{drawn.rest.map((d, i) => <path key={i} d={d} />)}</g>
    <path d={drawn.hole} fill="#a3202c" />
    <g clipPath={`url(#${id})`}><path d={drawn.hole} fill="none" stroke="#5d0f18" strokeWidth={9} transform="translate(0 4)" opacity={0.75} /></g>
    <path d={drawn.hole} fill="none" stroke="#e7edf7" strokeWidth={4} strokeLinejoin="round" /><path d={drawn.hole} fill="none" stroke="#7f8dab" strokeWidth={1.3} strokeLinejoin="round" />
  </svg>;
}
const FLOUR = (() => { const random = createSeededRandom("flour"); return Array.from({ length: 90 }, () => ({ x: random() * 400, y: random() * 320, r: 0.6 + random() * 1.7, o: 0.15 + random() * 0.4 })); })();

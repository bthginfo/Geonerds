import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { StationId } from "./network";
import { PAPER } from "./painter";
import styles from "./scene.module.css";
import { lineIndex, railOf, signSpot, spot, toPath, trackPoints, type MapView, type Point } from "./view";

/** Ways over the map: driven, planned and compared. */

/** A whole way as one line; `aside` moves it off the rails, to the right of its direction. */
export function pathOf(view: MapView, stations: readonly StationId[], aside = 0): string {
  const points: Point[] = [];
  for (let i = 1; i < stations.length; i++) {
    const line = trackPoints(view, stations[i - 1], stations[i]), last = line.length - 1;
    line.forEach(([x, y], k) => {
      const [ax, ay] = line[Math.max(0, k - 1)], [bx, by] = line[Math.min(last, k + 1)], long = Math.hypot(bx - ax, by - ay) || 1, off = aside * Math.min(1, k / 5, (last - k) / 5);
      points.push([x - ((by - ay) / long) * off, y + ((bx - ax) / long) * off]);
    });
  }
  return points.length ? toPath(points) : "";
}
const linesOf = (stations: readonly StationId[]) => [...new Set(stations.slice(1).map((id, i) => lineIndex(stations[i], id)))];

/** The golden band of a planned ride. The pieces of the rails stay visible on it, so that half hours can be counted. */
export function PlannedWay({ view, stations, thought }: { view: MapView; stations: readonly StationId[]; /** Not under way yet. */ thought: boolean }) {
  const { ui } = view, rails = useMemo(() => linesOf(stations).map((index) => { const { points, piece, gap } = railOf(view, index); return { index, d: toPath(points), piece, gap }; }), [view, stations]);
  return (
    <g className={thought ? styles.thought : undefined} strokeLinecap="butt">
      {rails.map(({ index, d }) => <path key={index} d={d} stroke={PAPER.deep} strokeWidth={12 * ui} />)}
      {rails.map(({ index, d }) => <path key={index} d={d} stroke="#ffd564" strokeWidth={8.6 * ui} />)}
      {rails.map(({ index, d, piece, gap }) => <path key={index} d={d} stroke="#8a2f12" strokeWidth={3 * ui} strokeDasharray={`${piece} ${gap}`} strokeDashoffset={-gap / 2} />)}
    </g>
  );
}

/** Where the train has been. */
export function DrivenWay({ view, stations }: { view: MapView; stations: readonly StationId[] }) {
  const d = useMemo(() => linesOf(stations).map((index) => toPath(railOf(view, index).points)).join(""), [view, stations]);
  return <path d={d} stroke="#ffcf6e" strokeWidth={6.4 * view.ui} strokeLinecap="butt" opacity={0.42} />;
}

export interface Compared { best: readonly StationId[]; yours: readonly StationId[]; /** Homes in the order of the best way. */ order: readonly StationId[]; same: boolean }

/** The best way in gold on the rails, the way of the player in ink beside it. */
export function ComparedWays({ view, ways, still }: { view: MapView; ways: Compared; still: boolean }) {
  const { ui } = view, passed = [...new Set(ways.best)].filter((id) => !ways.order.includes(id)), best = useMemo(() => pathOf(view, ways.best), [view, ways]), yours = useMemo(() => (ways.same ? "" : pathOf(view, ways.yours, 6 * view.ui)), [view, ways]);
  return (
    <>
      <path d={best} stroke={PAPER.deep} strokeWidth={9.5 * ui} />
      <path d={best} stroke="#ffd564" strokeWidth={6 * ui} pathLength={1} strokeDasharray="1 1" className={cn(!still && styles.draw)} />
      {passed.map((id) => { const [x, y] = spot(view, id); return <circle key={id} cx={x} cy={y} r={4.6 * ui} fill={PAPER.light} stroke={PAPER.deep} strokeWidth={2.2 * ui} />; })}
      {yours && <path d={yours} stroke={PAPER.light} strokeWidth={5.2 * ui} />}
      {yours && <path d={yours} stroke="#1f3a8a" strokeWidth={3.4 * ui} strokeDasharray={`0 ${6 * ui}`} />}
    </>
  );
}

/** In which order the best way comes past the homes. Lies over the names. */
export function OrderSigns({ view, order }: { view: MapView; order: readonly StationId[] }) {
  const { ui } = view, signs = useMemo(() => order.map((id) => signSpot(view, id)), [view, order]);
  return (
    <g fontFamily="var(--font-display)" fontWeight={700} fontSize={12.5 * ui} textAnchor="middle">
      {signs.map(([x, y], i) => <g key={order[i]} transform={`translate(${x} ${y})`}><circle r={8.2 * ui} fill={PAPER.gold} stroke={PAPER.deep} strokeWidth={1.6 * ui} /><text y={4.4 * ui} fill={PAPER.ink}>{i + 1}</text></g>)}
    </g>
  );
}

import { LINES, STATIONS, type StationId } from "./network";
import { lengthOf, nameSpot, trackPoints, type MapView, type Point } from "./view";

/** The small white train: a few carriages that follow the track one after the other. */

export const CARS = 3;
/** A carriage and the gap behind it. */
export const CAR = { long: 13.4, wide: 9.2, gap: 1 };
/** How far before a home the train stops, so that the lantern stays in sight. */
const HALT = 17;
/** From the middle of the first carriage to the middle of the last one. */
const LONG = (CARS - 1) * (CAR.long + CAR.gap);

/** The track of a ride, with the distance from its start at every point. */
interface Track {
  points: Point[]; at: number[];
  stations: readonly StationId[];
  /** Where each station lies. */
  ends: number[];
  /** Where the first carriage stands when the ride begins, and how far before the last station when it ends. */
  start: number; halt: number;
}

function measure(points: readonly Point[]): number[] {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return at;
}
/** The point after some distance; beyond the ends it goes straight on. */
export function along({ points, at }: Pick<Track, "points" | "at">, distance: number): Point {
  let i = 1;
  while (i < points.length - 1 && at[i] < distance) i++;
  const step = at[i] - at[i - 1] || 1, t = (distance - at[i - 1]) / step, [ax, ay] = points[i - 1], [bx, by] = points[i];
  return [ax + (bx - ax) * t, ay + (by - ay) * t];
}

/** Where the train waits before its first ride: on the line that starts here on which it hides least. */
function siding(view: MapView, at: StationId): StationId {
  let best = at, most = -1;
  for (const [a, b] of LINES) {
    if (a !== at && b !== at) continue;
    const other = a === at ? b : a, points = trackPoints(view, at, other), [x, y] = along({ points, at: measure(points) }, (LONG / 2 + 4) * view.ui);
    // A name is wide and flat, so nearness counts for more above and below it.
    const free = Math.min(...STATIONS.map(({ id }) => { const [nx, ny] = nameSpot(view, id); return Math.hypot((x - nx) / 2.2, y - ny); }));
    if (free > most) { most = free; best = other; }
  }
  return best;
}

export class Train {
  private view: MapView | null = null;
  private track: Track | null = null;
  private leg = 0;
  private head = 0;

  constructor(private readonly cars: readonly HTMLElement[], private readonly shadows: readonly HTMLElement[]) {}

  setView(view: MapView) {
    this.view = view;
    this.track = null;
    for (const car of [...this.cars, ...this.shadows]) { car.style.width = `${CAR.long * view.ui}px`; car.style.height = `${CAR.wide * view.ui}px`; }
  }
  stand(at: StationId, from: StationId | undefined, home: boolean) {
    if (!this.view) return;
    const start = from ?? siding(this.view, at), points = trackPoints(this.view, start, at), distances = measure(points);
    this.track = { points, at: distances, stations: [start, at], ends: [0, distances[distances.length - 1]], start: 0, halt: home ? HALT : 0 };
    this.roll(0, 1);
  }
  /** Lays the track for a ride, joined to the one on which the carriages still stand. */
  lay(stations: readonly StationId[], home: boolean) {
    const { view, track: old, leg } = this;
    if (!view || stations.length < 2) return;
    const { ui } = view, points: Point[] = [], ends: number[] = [];
    let start = 0;
    if (old && old.stations[leg + 1] === stations[0]) {
      const here = old.ends[leg + 1];
      // Back the way it came it does not turn around: a train has a nose at both ends.
      if (old.stations[leg] === stations[1]) start = here - this.head + LONG * ui;
      else {
        start = (LONG + CAR.long) * ui;
        for (let far = this.head - start; far < here - 1; far += 3 * ui) points.push(along(old, far));
      }
    }
    for (let i = 1; i < stations.length; i++) {
      const line = trackPoints(view, stations[i - 1], stations[i]);
      if (i === 1) { points.push(line[0]); ends.push(lengthOf(points)); }
      points.push(...line.slice(1));
      ends.push(lengthOf(points));
    }
    this.track = { points, at: measure(points), stations, ends, start, halt: home ? HALT : 0 };
    this.roll(0, 0);
  }
  /** On one line of the ride, so much of it done. */
  roll(leg: number, part: number) {
    if (!this.track || !this.view) return;
    const { ends, start, halt } = this.track, to = ends[leg + 1] - (leg + 2 === ends.length ? halt * this.view.ui : 0), from = Math.min(to, leg ? ends[leg] : start);
    this.leg = leg;
    this.head = from + (to - from) * part;
    this.place();
  }
  private place() {
    const { view, track, head } = this;
    if (!view || !track || track.points.length < 2) return;
    const { ui } = view;
    this.cars.forEach((car, i) => {
      const middle = head - i * (CAR.long + CAR.gap) * ui, axle = CAR.long * 0.32 * ui, [ax, ay] = along(track, middle - axle), [bx, by] = along(track, middle + axle);
      const turn = Math.atan2(by - ay, bx - ax), x = (ax + bx) / 2, y = (ay + by) / 2;
      const put = (dx: number, dy: number) => `translate(${(x + dx).toFixed(2)}px, ${(y + dy).toFixed(2)}px) translate(-50%, -50%) rotate(${turn.toFixed(3)}rad)`;
      car.style.transform = put(0, 0);
      if (this.shadows[i]) this.shadows[i].style.transform = put(1.5 * ui, 2.8 * ui);
    });
  }
}

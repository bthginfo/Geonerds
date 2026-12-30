import * as THREE from "three";
import { angleBetween, clamp, cross, dot, normalize, slerp, toLatLng, type Vec3 } from "@/components/globe/math";
import { heartHalf } from "./heart-shape";
import { PAPER } from "./paper";
import type { PaperShared } from "./paper-earth";
import { PaperBird } from "./paper-bird";
import { circlePoints, parallelPoints, Ribbon, wayPoints } from "./ribbons";
import type { Rider } from "./riders";

/** Height of the heart that the two ribbons draw, in pixels: with room for the player's heart, or without. */
const FULL_KNOT = 92, EMPTY_KNOT = 70;
/** Size of the player's heart once it has jumped into it. */
const HELD = 1.34;

/** When things happen, in seconds. */
const TAKE_OFF = 0.55, KNOT = 0.75, HOP = 0.36, REST = 0.3;
/** Height of the flight in Earth radii. */
const ALTITUDE = 0.034;
const LEFT = heartHalf(-1), RIGHT = heartHalf(1);
/** Share of the outline from the tip to the top of a lobe: there the birds sit down. */
const PERCH = RIGHT.reduce((best, [, y], i) => (y > RIGHT[best][1] ? i : best), 0) / (RIGHT.length - 1);

export interface MeetingPlan {
  a: Vec3;
  b: Vec3;
  middle: Vec3;
  heart: Vec3;
  /** Where the tie of the player's heart ends: in the middle, or at the nearest point of the equator. */
  goal: Vec3;
  /** Radians around the middle that count as right. */
  reach: number;
  good: boolean;
  /** The heart lies so close that a tie between the two would only be a blot. */
  spot: boolean;
  /** From pole to pole: the middle is the whole equator, and somebody rides along. */
  riders?: readonly [Rider, Rider];
}

/** Brings a point of the globe before everything else without moving it on the screen; `gap` before what is there already. */
export type Front = (point: Vec3, gap?: number) => { at: Vec3; scale: number; hidden: boolean };

export interface MeetingEvents { takeOff: (seconds: number) => void; meet: () => void; hold: () => void }

const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const step = (t: number, from: number, seconds: number) => clamp((t - from) / seconds, 0, 1);
const times = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];

/**
 * The one big moment of a round. Two paper birds leave both cities at once, fly
 * equally fast along the shortest way and lay ribbons behind them. Where they
 * meet the ribbons cross and draw a heart, and the birds sit down on it.
 */
export class Meeting {
  readonly group = new THREE.Group();
  readonly seconds: number;
  /** 0 until the birds have met, 1 when the player's heart is in the middle of theirs. */
  private held = 0;
  private t = 0;
  private readonly flight: number;
  private readonly met: number;
  private readonly birds: readonly [PaperBird, PaperBird];
  private readonly ways: readonly [Ribbon, Ribbon];
  private readonly halves: readonly [Ribbon, Ribbon];
  private readonly knot = new THREE.Group();
  /** The knot stands closer to the viewer than the globe, so a pixel is shorter there. */
  private readonly knotPixel = { value: 0.005 };
  private readonly signs: readonly Ribbon[];
  private readonly tie: Ribbon | null;
  /** Which lobe each bird flies: straight on, so that the ribbons cross. */
  private readonly sides: readonly [1 | -1, 1 | -1];
  private readonly size: number;
  private readonly told = { off: false, met: false, held: false };

  constructor(private readonly plan: MeetingPlan, private readonly shared: PaperShared, private readonly events: MeetingEvents) {
    const { a, b, middle, heart, goal, reach, riders } = plan, angle = angleBetween(a, middle);
    this.flight = 1.15 + angle * 0.62;
    this.met = TAKE_OFF + this.flight;
    this.seconds = this.met + KNOT + (plan.good ? HOP : 0) + REST;
    const east = normalize(cross([0, 1, 0], middle)), side = dot(normalize([middle[0] - a[0], middle[1] - a[1], middle[2] - a[2]]), east) >= 0 ? 1 : -1;
    this.sides = [side, -side as 1 | -1];
    this.size = plan.good || riders ? FULL_KNOT : EMPTY_KNOT;
    this.birds = [new PaperBird(PAPER.birdA, PAPER.birdALight, shared), new PaperBird(PAPER.birdB, PAPER.birdBLight, shared)];
    this.ways = [new Ribbon(wayPoints(a, middle), shared, { color: PAPER.berry, width: 5 }), new Ribbon(wayPoints(b, middle), shared, { color: PAPER.wine, width: 5 })];
    this.halves = [this.half(0, PAPER.berry), this.half(1, PAPER.wine)];
    const { lat, lng } = toLatLng(middle), degrees = (reach * 180) / Math.PI;
    this.signs = riders
      ? [new Ribbon(parallelPoints(lat, lng), shared, { color: PAPER.heart, width: 5, order: 2 }), ...[1, -1].map((s) => new Ribbon(parallelPoints(lat + s * degrees, lng), shared, { color: PAPER.wine, width: 2.2, dash: 9, shadow: 0, order: 2 }))]
      : [new Ribbon(circlePoints(middle, reach), shared, { color: PAPER.wine, width: 2.4, dash: 9, shadow: 0, order: 2 })];
    // On the way from pole to pole only white can be seen.
    const onWay = riders && plan.good;
    this.tie = plan.spot ? null : new Ribbon(wayPoints(heart, goal, 1.0045), shared, { color: onWay ? PAPER.white : PAPER.heart, width: onWay ? 2.4 : 3.2, dash: 8, shadow: onWay ? 0 : 0.25, order: 4 });
    this.knot.add(...this.halves.map((ribbon) => ribbon.mesh));
    this.group.add(this.knot, ...this.birds.map((bird) => bird.group), ...[...this.ways, ...this.signs, ...(this.tie ? [this.tie] : [])].map((ribbon) => ribbon.mesh));
    riders?.forEach((rider, i) => rider.ride(this.birds[i].saddle));
  }

  get over() { return this.t >= this.seconds; }
  /** The cities get their marks when the birds unfold, and their names when these have left. */
  get marked() { return this.t >= 0.1; }
  get named() { return this.t >= TAKE_OFF + this.flight * 0.42; }
  /** The birds have met, so the distance may appear. */
  get known() { return this.t >= this.met + 0.2; }

  /** To the last picture at once. */
  finish() { this.told.off = this.told.met = this.told.held = true; this.t = Math.max(this.t, this.seconds + 5); }

  /** Where the tip of the player's heart belongs now, and how large it is. */
  hold(front: Front): { at: Vec3; grow: number; hidden: boolean } | null {
    if (!this.plan.good) return null;
    const e = smooth(this.held), rise = Math.sin(Math.PI * this.held) * 0.35, middle = front(times(this.plan.middle, 1.006)), start = front(times(this.plan.heart, 1.004));
    const size = this.size * this.shared.uPixel.value * middle.scale, up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.knot.quaternion).toArray();
    return { at: [0, 1, 2].map((k) => start.at[k] + (middle.at[k] + up[k] * size * 0.155 - start.at[k]) * e + up[k] * size * rise) as Vec3, grow: 1 + (HELD - 1) * e, hidden: middle.hidden };
  }

  update(dt: number, camera: THREE.Camera, front: Front) {
    this.t += dt;
    const { plan, t, met } = this, p = step(t, TAKE_OFF, this.flight), e = p * 0.45 + smooth(p) * 0.55, drawn = step(t, met, KNOT);
    if (t >= TAKE_OFF && !this.told.off) { this.told.off = true; this.events.takeOff(this.flight); }
    if (t >= met && !this.told.met) { this.told.met = true; this.events.meet(); }
    this.held = step(t, met + KNOT * 0.8, HOP);
    if (plan.good && this.held >= 1 && !this.told.held) { this.told.held = true; this.events.hold(); }

    // The knot faces the viewer and stands before everything else.
    const place = front(times(plan.middle, 1.006), 0.04), size = this.size * this.shared.uPixel.value * place.scale;
    const swell = 1 + 0.1 * Math.sin(Math.PI * step(t, met + KNOT, 0.32));
    this.knot.visible = !place.hidden;
    this.knot.position.set(...place.at);
    this.knot.quaternion.copy(camera.quaternion);
    this.knot.scale.setScalar(size * swell);
    this.knotPixel.value = this.shared.uPixel.value * place.scale;
    this.knot.updateMatrixWorld();

    ([plan.a, plan.b] as const).forEach((from, i) => {
      const bird = this.birds[i], unfold = step(t, 0.12, 0.34);
      this.ways[i].head = e;
      this.halves[i].head = smooth(drawn);
      if (t < met) {
        const height = 1.004 + ALTITUDE * smooth(e / 0.12) * (1 - 0.6 * smooth((e - 0.82) / 0.18));
        const at = slerp(from, plan.middle, e), ahead = slerp(from, plan.middle, Math.min(1.02, e + 0.02));
        bird.spread = smooth(unfold);
        bird.pose(times(at, height), [ahead[0] - at[0], ahead[1] - at[1], ahead[2] - at[2]], camera, unfold > 0 ? 0.35 + 0.65 * smooth(unfold) + 0.12 * Math.sin(Math.PI * unfold) : 0);
      } else {
        // Along the outline up to the lobe, there it lands and folds its wings.
        const u = Math.min(PERCH, smooth(drawn)), path = this.sides[i] > 0 ? RIGHT : LEFT, n = path.length - 1, k = Math.min(n - 1, Math.floor(u * n)), f = u * n - k;
        const landed = smooth(step(t, met + KNOT * 0.72, 0.3)), away = 0.035 + 0.02 * landed;
        const x = path[k][0] + (path[k + 1][0] - path[k][0]) * f, y = path[k][1] + (path[k + 1][1] - path[k][1]) * f;
        const forward = new THREE.Vector3(path[k + 1][0] - path[k][0], (path[k + 1][1] - path[k][1]) * (1 - landed) + 0.004 * landed, 0).applyQuaternion(camera.quaternion);
        const spot = new THREE.Vector3(x, y + away * landed, 0.16).applyMatrix4(this.knot.matrixWorld);
        bird.spread = 1 - 0.86 * landed;
        bird.tempo = 3.6 - 2.6 * landed;
        bird.pose(spot.toArray(), forward.toArray(), camera, place.hidden ? 0 : (1 - (plan.riders ? 0.1 : plan.good ? 0.3 : 0.42) * smooth(drawn)) * place.scale);
      }
      bird.update(dt);
    });
    this.signs.forEach((sign, i) => { sign.head = smooth(step(t, met + 0.1 * i, 0.6)); });
    if (this.tie) this.tie.head = smooth(step(t, met + 0.1, 0.5));
  }

  dispose() {
    [...this.ways, ...this.halves, ...this.signs, ...(this.tie ? [this.tie] : [])].forEach((ribbon) => ribbon.dispose());
    this.birds.forEach((bird) => bird.dispose());
    this.group.removeFromParent();
  }

  private half(bird: 0 | 1, color: string) {
    return new Ribbon((this.sides[bird] > 0 ? RIGHT : LEFT).map(([x, y]): Vec3 => [x, y, 0]), { uSun: this.shared.uSun, uPixel: this.knotPixel }, { color, width: 5.4, flat: true, order: 6 });
  }
}

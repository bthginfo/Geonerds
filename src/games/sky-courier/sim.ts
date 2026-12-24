/**
 * Rules of Sky Courier without any drawing: flight on a unit sphere, jobs, fuel, combo,
 * pick-ups and storms. Same seed and same inputs give the same run.
 */
import { angleBetween, clamp, cross, dot, EARTH_RADIUS_KM, normalize, rotateAround, slerp, toVec3, type Vec3 } from "@/components/globe/math";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { COURIER_CITIES, type CourierCity } from "./cities";

const DEG = Math.PI / 180;
export const kmToRad = (km: number) => km / EARTH_RADIUS_KM;

interface Tuning {
  maxTier: number;
  /** Cruising speed in degrees of arc per second. */
  speed: number;
  /** Full tank in seconds of cruising. */
  tank: number;
  /** Refuel on delivery as a multiple of the straight flying time to the next city. */
  refuel: number;
  refuelStep: number;
  /** From this distance the target shows its light beam. */
  beamKm: number;
  stormsFrom: number;
  maxStorms: number;
}

export const TUNING: Record<Difficulty, Tuning> = {
  easy: { maxTier: 1, speed: 2.5, tank: 48, refuel: 2.2, refuelStep: 0.085, beamKm: 1900, stormsFrom: 5, maxStorms: 3 },
  medium: { maxTier: 2, speed: 2.75, tank: 44, refuel: 2.1, refuelStep: 0.09, beamKm: 1500, stormsFrom: 3, maxStorms: 4 },
  hard: { maxTier: 3, speed: 3, tank: 40, refuel: 2, refuelStep: 0.095, beamKm: 1100, stormsFrom: 2, maxStorms: 6 },
};
const MIN_REFUEL = 0.55;

export const TURN_RATE = 84 * DEG;
export const DELIVER_ANGLE = 2.1 * DEG;
const PICKUP_ANGLE = 1.5 * DEG;
export const STORM_ANGLE = 2.6 * DEG;
export const BOOST_SPEED = 1.65;
const BOOST_BURN = 2.3;
const STORM_FUEL = 6;
export const CAN_FUEL = 8;
const COIN_POINTS = 2;
export const MAX_COMBO = 8;

export interface Input { steer: number; boost: boolean }
export interface Job { city: CourierCity; at: Vec3; km: number; /** Deliver inside this many seconds to keep the combo. */ express: number; clock: number }
export interface Delivery { city: CourierCity; km: number; seconds: number; points: number; express: boolean }
export interface Pickup { id: number; kind: "coin" | "fuel"; at: Vec3 }
export interface Storm { id: number; at: Vec3 }

export type SimEvent =
  | { type: "delivered"; delivery: Delivery; combo: number }
  | { type: "job"; job: Job }
  | { type: "skipped"; city: CourierCity }
  | { type: "coin" | "fuel"; at: Vec3 }
  | { type: "storm" }
  | { type: "beam" }
  | { type: "empty" }
  | { type: "over" };

export function courierPool(difficulty: Difficulty): CourierCity[] {
  return COURIER_CITIES.filter((c) => c.tier <= TUNING[difficulty].maxTier);
}

export class CourierSim {
  readonly pool: CourierCity[];
  readonly start: CourierCity;
  readonly tuning: Tuning;
  position: Vec3;
  /** Unit tangent: where the nose points. */
  heading: Vec3;
  steer = 0;
  boosting = false;
  /** Current speed in radians per second. */
  speed: number;
  fuel: number;
  elapsed = 0;
  score = 0;
  combo = 1;
  bestCombo = 1;
  job: Job;
  readonly deliveries: Delivery[] = [];
  readonly failed: CourierCity[] = [];
  pickups: Pickup[] = [];
  storms: Storm[] = [];
  phase: "fly" | "glide" | "over" = "fly";
  beamOn = false;
  private readonly random: () => number;
  private readonly recent: string[] = [];
  private events: SimEvent[] = [];
  private nextId = 1;
  private coinClock = 3;
  private canClock = 16;
  private stormClock = 0;
  private stormShield = 0;
  private glide = 0;

  /** Cities to deliver to first; practice only. */
  private readonly first: string[];

  constructor(readonly difficulty: Difficulty, seed: string, readonly practice?: { first?: Iterable<string> }) {
    this.first = [...(practice?.first ?? [])];
    this.tuning = TUNING[difficulty];
    this.random = createSeededRandom(`${seed}:sky-courier`);
    this.pool = courierPool(difficulty);
    const starts = this.pool.filter((c) => c.tier === 1 && Math.abs(c.lat) < 56);
    this.start = starts[Math.floor(this.random() * starts.length)];
    this.position = toVec3(this.start.lat, this.start.lng);
    this.recent.push(this.start.en);
    this.fuel = this.tuning.tank;
    this.speed = this.cruise;
    this.heading = [0, 1, 0];
    this.job = this.createJob(this.start);
    // Take off roughly, but not exactly, towards the first city.
    this.heading = rotateAround(this.directionTo(this.job.at), this.position, (this.random() < 0.5 ? -1 : 1) * (35 + this.random() * 25) * DEG);
  }

  /** Cruising speed; rises by 2.5 % per delivery up to +60 %. */
  get cruise() { return this.tuning.speed * DEG * Math.min(1.6, 1 + this.deliveries.length * 0.025); }
  get distanceKm() { return angleBetween(this.position, this.job.at) * EARTH_RADIUS_KM; }
  get fuelShare() { return clamp(this.fuel / this.tuning.tank, 0, 1); }

  /** Signed angle from the nose to a place: negative = left, positive = right. */
  bearingTo(at: Vec3): number {
    const d = this.directionTo(at);
    return -Math.atan2(dot(cross(this.heading, d), this.position), dot(this.heading, d));
  }

  drain(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  skip() {
    if (this.phase !== "fly") return;
    this.failed.push(this.job.city);
    this.combo = 1;
    this.fuel = Math.max(1, this.fuel - 4);
    this.events.push({ type: "skipped", city: this.job.city });
    this.assign(null);
  }

  update(dt: number, input: Input) {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 60) this.step(Math.min(left, 1 / 60), input);
  }

  private step(dt: number, input: Input) {
    if (this.phase === "over") return;
    this.elapsed += dt;
    const flying = this.phase === "fly";
    this.steer += (clamp(input.steer, -1, 1) - this.steer) * (1 - Math.exp(-7.5 * dt));
    this.boosting = flying && input.boost;
    const target = flying ? this.cruise * (this.boosting ? BOOST_SPEED : 1) : this.cruise * 0.45;
    this.speed += (target - this.speed) * (1 - Math.exp(-(flying ? 3.2 : 1.2) * dt));

    // Turn around the local vertical, then follow the great circle.
    if (this.steer) this.heading = rotateAround(this.heading, this.position, -this.steer * TURN_RATE * dt);
    const axis = normalize(cross(this.position, this.heading));
    this.position = normalize(rotateAround(this.position, axis, this.speed * dt));
    this.heading = normalize(cross(axis, this.position));

    if (!flying) {
      this.glide -= dt;
      if (this.glide <= 0) { this.phase = "over"; this.events.push({ type: "over" }); }
      return;
    }

    // Practice flights have time to look around.
    this.fuel -= dt * (this.boosting ? BOOST_BURN : 1) * (this.practice ? 0.5 : 1);
    this.job.clock += dt;
    if (!this.beamOn && this.distanceKm < this.tuning.beamKm) { this.beamOn = true; this.events.push({ type: "beam" }); }
    if (angleBetween(this.position, this.job.at) < DELIVER_ANGLE) this.deliver();
    this.collect();
    this.weather(dt);
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.phase = "glide";
      this.glide = 2.2;
      this.events.push({ type: "empty" });
    }
  }

  private deliver() {
    const { city, km, clock, express } = this.job;
    const fast = clock <= express;
    this.combo = fast ? Math.min(MAX_COMBO, this.combo + (this.deliveries.length ? 1 : 0)) : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const speedBonus = 20 * clamp(1 - clock / (express * 1.15), 0, 1);
    const points = Math.round((15 + km / 90 + speedBonus) * (1 + (this.combo - 1) * 0.15) * DIFFICULTY_MULTIPLIER[this.difficulty]);
    this.score += points;
    const delivery: Delivery = { city, km: Math.round(km), seconds: clock, points, express: fast };
    this.deliveries.push(delivery);
    this.events.push({ type: "delivered", delivery, combo: this.combo });
    this.assign(city);
    const ideal = kmToRad(this.job.km) / this.cruise, n = this.deliveries.length;
    this.fuel = Math.min(this.tuning.tank, this.fuel + ideal * Math.max(MIN_REFUEL, this.tuning.refuel - n * this.tuning.refuelStep));
  }

  private assign(from: CourierCity | null) {
    this.job = this.createJob(from);
    this.beamOn = false;
    this.events.push({ type: "job", job: this.job });
  }

  private createJob(from: CourierCity | null): Job {
    const n = this.deliveries?.length ?? 0;
    const origin = from ? toVec3(from.lat, from.lng) : this.position;
    const min = Math.min(1500, 800 + n * 60), max = Math.min(6500, 2300 + n * 260);
    let options: { city: CourierCity; km: number }[] = [];
    for (let stretch = 1; options.length < 3 && stretch < 5; stretch += 0.5) {
      options = this.pool
        .filter((city) => !this.recent.includes(city.en))
        .map((city) => ({ city, km: angleBetween(origin, toVec3(city.lat, city.lng)) * EARTH_RADIUS_KM }))
        .filter(({ km }) => km > min && km < max * stretch);
    }
    const wanted = this.first.shift();
    const city = this.pool.find((c) => c.en === wanted) ?? options[Math.floor(this.random() * options.length)].city;
    this.recent.push(city.en);
    if (this.recent.length > Math.min(28, Math.floor(this.pool.length / 2))) this.recent.shift();
    const at = toVec3(city.lat, city.lng), km = angleBetween(this.position, at) * EARTH_RADIUS_KM;
    return { city, at, km, express: (kmToRad(km) / this.cruise) * 1.75 + 3, clock: 0 };
  }

  private collect() {
    this.pickups = this.pickups.filter((item) => {
      const angle = angleBetween(this.position, item.at);
      if (angle < PICKUP_ANGLE) {
        if (item.kind === "coin") this.score += Math.round(COIN_POINTS * DIFFICULTY_MULTIPLIER[this.difficulty]);
        else this.fuel = Math.min(this.tuning.tank, this.fuel + CAN_FUEL);
        this.events.push({ type: item.kind, at: item.at });
        return false;
      }
      return angle < 38 * DEG;
    });
  }

  private weather(dt: number) {
    this.coinClock -= dt;
    this.canClock -= dt;
    this.stormClock -= dt;
    this.stormShield -= dt;
    if (this.coinClock <= 0) {
      this.coinClock = 6 + this.random() * 4;
      if (this.pickups.length < 16) {
        // On easy the coins point the right way; later they are just a tempting detour.
        const spread = this.difficulty === "easy" ? 12 : 60;
        const toTarget = this.difficulty === "easy" ? this.bearingTo(this.job.at) : 0;
        const line = rotateAround(this.heading, this.position, -(clamp(toTarget, -1, 1) + (this.random() - 0.5) * 2 * spread * DEG));
        const axis = normalize(cross(this.position, line)), bend = (this.random() - 0.5) * 0.22;
        for (let i = 0; i < 5; i++) {
          const along = rotateAround(this.position, axis, (15 + i * 2.1) * DEG);
          this.pickups.push({ id: this.nextId++, kind: "coin", at: normalize(rotateAround(along, this.position, bend * i * 0.3)) });
        }
      }
    }
    if (this.canClock <= 0) {
      this.canClock = 19 + this.random() * 9;
      this.pickups.push({ id: this.nextId++, kind: "fuel", at: this.ahead(16 + this.random() * 8, 40) });
    }
    if (this.deliveries.length >= this.tuning.stormsFrom && this.stormClock <= 0) {
      this.stormClock = 2.2;
      this.storms = this.storms.filter((s) => angleBetween(s.at, this.position) < 34 * DEG);
      const limit = Math.min(this.tuning.maxStorms, 1 + Math.floor((this.deliveries.length - this.tuning.stormsFrom) / 3));
      if (this.storms.length < limit) {
        const at = this.ahead(24 + this.random() * 7, 45);
        if (angleBetween(at, this.job.at) > 6 * DEG && this.storms.every((s) => angleBetween(s.at, at) > 8 * DEG)) this.storms.push({ id: this.nextId++, at });
      }
    }
    if (this.stormShield <= 0 && this.storms.some((s) => angleBetween(s.at, this.position) < STORM_ANGLE)) {
      this.stormShield = 3.5;
      this.fuel = Math.max(0.5, this.fuel - STORM_FUEL);
      this.speed *= 0.55;
      this.events.push({ type: "storm" });
    }
  }

  private ahead(degrees: number, spread: number): Vec3 {
    const line = rotateAround(this.heading, this.position, (this.random() - 0.5) * 2 * spread * DEG);
    return normalize(rotateAround(this.position, normalize(cross(this.position, line)), degrees * DEG));
  }

  private directionTo(at: Vec3): Vec3 {
    const step = slerp(this.position, at, 0.01), d: Vec3 = [step[0] - this.position[0], step[1] - this.position[1], step[2] - this.position[2]];
    const along = dot(d, this.position);
    return normalize([d[0] - this.position[0] * along, d[1] - this.position[1] * along, d[2] - this.position[2] * along]);
  }
}

/**
 * Scripted pilot for tests and tuning. `error` is how far off (degrees) its idea of the
 * target is before the beam shows; it corrects itself every few seconds like a player.
 */
export function botInput(sim: CourierSim, memory: { off: number; next: number }, error: number, random: () => number, boostWhenRich = false): Input {
  if (sim.elapsed >= memory.next) { memory.next = sim.elapsed + 2.5 + random() * 2; memory.off = (random() - 0.5) * 2 * error * DEG; }
  let bearing = sim.bearingTo(sim.job.at) + (sim.beamOn ? 0 : memory.off);
  // Steers around storms ahead unless about to deliver.
  for (const storm of sim.storms) {
    const angle = angleBetween(storm.at, sim.position), side = sim.bearingTo(storm.at);
    if (angle < 9 * DEG && Math.abs(side) < 0.6 && angleBetween(sim.position, sim.job.at) > angle) bearing += side > 0 ? -0.7 : 0.7;
  }
  // A target inside the turning circle needs a wider approach first.
  const near = angleBetween(sim.position, sim.job.at) < 4.5 * DEG;
  if (near && Math.abs(bearing) > 1.2) return { steer: Math.abs(bearing) > 2.4 ? 0 : Math.sign(bearing), boost: false };
  return { steer: clamp(bearing * 3, -1, 1), boost: boostWhenRich && sim.fuelShare > 0.75 && Math.abs(bearing) < 0.2 };
}

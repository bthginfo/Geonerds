import { COUNTRIES } from "@/data/countries";
import { clamp, damp, wrapLng, type LatLng } from "@/components/globe/math";
import { streakBonus } from "@/games/season-kit";
import { createSeededRandom } from "@/lib/random";
import { DIFFICULTY_MULTIPLIER } from "@/lib/scoring";
import type { Difficulty } from "@/lib/types";
import { countryAt, gapTo, type World } from "./world";

export const WISHES = 12;
export const FALL_SECONDS = 0.75;
export const MIN_LAT = -52, MAX_LAT = 70;
const RULES: Record<Difficulty, { area: number; tier: number; speed: number; tolerance: number }> = {
  easy: { area: 400_000, tier: 2, speed: 8, tolerance: 2 },
  medium: { area: 150_000, tier: 3, speed: 10, tolerance: 1.2 },
  hard: { area: 35_000, tier: 4, speed: 12, tolerance: 0.6 },
};
/** Degrees of latitude the sleigh can climb or sink per second. */
const CLIMB = 34;

export interface Wish { cca3: string; good?: boolean; points: number; landed?: string | null; missed?: boolean }
export interface Parcel { from: LatLng; age: number; wish: number }

/** The sleigh follows the night westwards. The player picks the latitude and the moment to drop. */
export class SleighSim {
  lng = 178;
  lat = 10;
  /** Latitude the player wants; the sleigh follows smoothly. */
  aim = 10;
  elapsed = 0;
  readonly wishes: Wish[] = [];
  parcel: Parcel | null = null;
  over = false;
  /** How many gifts this flight has. */
  readonly total: number;
  /** Degrees the sleigh still rushes west until the next country lies ahead; only with a short list of wishes. */
  private rush = 0;
  private readonly random: () => number;
  private readonly rule: (typeof RULES)[Difficulty];
  private readonly pool: string[];

  /** `only` deals just these countries, to practise them. */
  constructor(readonly world: World, readonly difficulty: Difficulty, seed: string, private readonly only?: ReadonlySet<string>) {
    this.random = createSeededRandom(`sleigh-drop:${seed}`);
    this.rule = RULES[difficulty];
    this.pool = COUNTRIES.filter((c) => {
      const box = world.boxes.get(c.cca3);
      return box && c.independent && c.area >= this.rule.area && c.difficulty <= this.rule.tier && box.lat > MIN_LAT && box.lat < MAX_LAT;
    }).map((c) => c.cca3).filter((code) => !only || only.has(code));
    this.total = only ? this.pool.length : WISHES;
    this.nextWish();
  }

  get wish(): Wish { return this.wishes[this.wishes.length - 1]; }
  get streak(): number { let n = 0; for (let i = this.wishes.length - 1; i >= 0; i--) { if (this.wishes[i].good) n++; else if (this.wishes[i].good === false) break; } return n; }

  /** Degrees west of the sleigh, 0 to 360. */
  private ahead(lng: number) { return (((this.lng - lng) % 360) + 360) % 360; }
  /** How far the middle of the wished country still is. */
  get distance(): number { const d = this.ahead(this.world.boxes.get(this.wish.cca3)!.lng); return d > 300 && !this.rush ? d - 360 : d; }

  private nextWish() {
    const used = new Set(this.wishes.map((wish) => wish.cca3));
    const reach = (d: number) => (d / this.rule.speed) * CLIMB * 0.45 + 6;
    const options = this.pool.filter((code) => !used.has(code)).map((code) => {
      const box = this.world.boxes.get(code)!;
      return { code, edge: this.ahead(box.east), d: this.ahead(box.lng), up: Math.abs(clamp(box.lat, MIN_LAT, MAX_LAT) - this.lat) };
    }).filter((o) => o.edge >= 9 && o.edge <= 200 && o.d >= 22 && o.up <= reach(o.edge)).sort((a, b) => a.d - b.d);
    const first = options[0]?.d ?? 0, close = options.filter((o) => o.d <= Math.max(58, first + 14));
    const pick = close[Math.floor(this.random() * close.length)] ?? options[0];
    if (!pick && this.only) {
      const code = this.pool.find((other) => !used.has(other)) ?? this.pool[0];
      this.rush = (this.ahead(this.world.boxes.get(code)!.lng) - 70 + 360) % 360;
      this.wishes.push({ cca3: code, points: 0 });
      return;
    }
    this.wishes.push({ cca3: pick?.code ?? this.pool.find((code) => !used.has(code)) ?? this.pool[0], points: 0 });
  }

  drop(): boolean {
    if (this.over || this.parcel || this.rush || this.wish.good !== undefined) return false;
    this.parcel = { from: { lat: this.lat, lng: this.lng }, age: 0, wish: this.wishes.length - 1 };
    return true;
  }

  /** Advances the flight; returns the wish that was just settled, if any. */
  step(dt: number): Wish | null {
    if (this.over) return null;
    this.elapsed += dt;
    if (this.rush) {
      const hop = Math.min(this.rush, 220 * dt);
      this.rush -= hop;
      this.lng = wrapLng(this.lng - hop);
      return null;
    }
    // A tailwind shortens the long way across an ocean.
    const wind = clamp(this.distance / 38, 1, 2.6), pace = 1 + this.wishes.length * 0.025;
    this.lng = wrapLng(this.lng - this.rule.speed * pace * wind * dt);
    this.aim = clamp(this.aim, MIN_LAT, MAX_LAT);
    this.lat += clamp(damp(this.lat, this.aim, 7, dt) - this.lat, -CLIMB * dt, CLIMB * dt);
    const wish = this.wish;
    if (this.parcel) {
      this.parcel.age += dt;
      if (this.parcel.age < FALL_SECONDS) return null;
      const { from } = this.parcel, streak = this.streak;
      this.parcel = null;
      wish.landed = countryAt(this.world, from);
      return this.settle(wish, gapTo(this.world, wish.cca3, from) <= this.rule.tolerance, streak);
    }
    const box = this.world.boxes.get(wish.cca3)!, behind = wrapLng(this.lng - wrapLng(box.west)) < -this.rule.tolerance;
    if (behind && this.distance < 0) { wish.missed = true; return this.settle(wish, false, 0); }
    return null;
  }

  private settle(wish: Wish, good: boolean, streak: number): Wish {
    wish.good = good;
    wish.points = good ? Math.round((100 + streakBonus(streak)) * DIFFICULTY_MULTIPLIER[this.difficulty]) : 0;
    if (this.wishes.length >= this.total) this.over = true; else this.nextWish();
    return wish;
  }
}

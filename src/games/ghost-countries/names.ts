import type { Spot } from "@/games/jigsaw/region";
import { contains } from "./boxes";
import { toScreen, type Rect, type Size, type View } from "./camera";
import { CHIP_HEIGHT, drawChip, drawLead, widthOfChip, type Chip, type ChipKind } from "./chips";
import { STAR_PX } from "./overlay";
import { between, groundOf, lineTo, middleOf, placeNames, type Tag } from "./placing";
import type { Land } from "./plane";
import { step } from "./scene";

/** The names on the map: which countries say theirs, and when a name looks for a new place. */

/** So many names while the ghost still waits: more would hide the countries it is looking for. */
const MOST = 2, MOST_ASKED = 3;
/** Air around the spot of a country and around the star of a place. */
const AIR = 5;

interface Name extends Chip { land: Land }
interface Shown extends Chip { spot: Spot; /** None for a place inside a country. */ land?: Land }
interface Standing {
  /** Where its country was on the screen when the place was found. */
  at: Spot;
  rect: Rect;
  place: Rect;
  line: boolean;
  /** What is left of the way from its last place. */
  way: Spot;
}

export interface Scenery {
  view: View;
  /** Where the map is going. Names are placed for this view, so that they need not move again when it gets there. */
  goal: View;
  size: Size;
  dt: number;
  calm: boolean;
  still: boolean;
  bounds: Rect;
  avoid: readonly Rect[];
  /** Before the answer only the latest, while the ghost flies only a wrong one, at last all of them. */
  which: "latest" | "wrong" | "all";
  /** Faces of ghosts that are at home. */
  faces: (view: View) => readonly Rect[];
  star: { at: Spot; name: string } | null;
}

const square = ([x, y]: Spot, r: number): Rect => ({ x: x - r, y: y - r, w: 2 * r, h: 2 * r });
const both = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
const moved = ({ x, y, w, h }: Rect, dx: number, dy: number): Rect => ({ x: x + dx, y: y + dy, w, h });

export class Names {
  private names: Name[] = [];
  private readonly standing = new Map<string, Standing>();
  private key = "";
  private seen: View | null = null;

  constructor(private readonly font: string, private readonly nameOf: (code: string) => string) {}

  clear() { this.names = []; this.standing.clear(); this.key = ""; }

  add(land: Land, kind: ChipKind) {
    const code = land.code!;
    this.names = [...this.names.filter((name) => name.code !== code), { code, kind, land, text: this.nameOf(code) }];
  }

  /** Tapped after the answer. */
  ask(land: Land) {
    const known = this.names.find((name) => name.code === land.code);
    // A name that found no place comes first now.
    if (known) { if (!this.standing.has(known.code)) this.add(land, known.kind); return; }
    const asked = this.names.filter((name) => name.kind === "name");
    if (asked.length >= MOST_ASKED) this.names = this.names.filter((name) => name !== asked[0]);
    this.add(land, "name");
  }

  draw(ctx: CanvasRenderingContext2D, scenery: Scenery) {
    const { view, goal, size, dt, calm, still, bounds, which, star } = scenery;
    const chosen = which === "latest" ? this.names.slice(-MOST) : which === "all" ? this.names : this.names.slice(-1).filter((name) => name.kind === "wrong");
    const shown = chosen.map((name): Shown => ({ ...name, spot: name.land.at })).reverse();
    if (star) shown.push({ code: "", kind: "name", text: star.name, spot: star.at });
    if (!shown.length) return;
    ctx.save();
    ctx.font = `600 13px ${this.font}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const key = shown.map(({ code, kind }) => `${code} ${kind}`).join();
    // Under a finger the names travel with the map, and look for new places when it lies still.
    if (key !== this.key || (this.seen !== goal && (still || view !== goal))) { this.key = key; this.seen = goal; this.place(ctx, shown, scenery); }
    const rest = calm ? 0 : 1 - step(11, dt);
    const drawn = shown.flatMap((chip) => {
      const stands = this.standing.get(chip.code), at = toScreen(view, size, chip.spot);
      if (!stands || !contains(bounds, at)) return [];
      const dx = at[0] - stands.at[0], dy = at[1] - stands.at[1], way = stands.way = [stands.way[0] * rest, stands.way[1] * rest];
      const rect = moved(stands.rect, dx + way[0], dy + way[1]), place = moved(stands.place, dx, dy);
      return [{ chip, rect, line: stands.line && lineTo(place, rect), dot: place.w <= AIR * 2 }];
    });
    for (const { chip, line, dot } of drawn) if (line) drawLead(ctx, chip.kind, line, dot);
    for (const { chip, rect } of drawn.reverse()) drawChip(ctx, chip, rect);
    ctx.restore();
  }

  private place(ctx: CanvasRenderingContext2D, shown: readonly Shown[], { goal, size, bounds, avoid, faces, which }: Scenery) {
    const asleep = faces(goal), old = new Map(this.standing);
    /** Where a name would be if it had simply kept its distance from its country. */
    const kept = (code: string, at: Spot) => { const before = old.get(code); return before && moved(before.rect, at[0] - before.at[0], at[1] - before.at[1]); };
    const inside = shown.map((chip) => ({ chip, at: toScreen(goal, size, chip.spot) })).filter(({ at }) => contains(bounds, at));
    const tags = inside.map(({ chip, at }): Tag => {
      const { code, kind, land } = chip, spot = square(at, land ? AIR : STAR_PX), face = land && asleep.find((other) => between(other, spot) < AIR);
      const place = face ? both(face, spot) : spot, [x, y] = middleOf(place), last = kept(code, at), [lastX, lastY] = last ? middleOf(last) : [x, y];
      return {
        place, w: widthOfChip(ctx, chip), h: CHIP_HEIGHT, ground: land && groundOf(land, goal, size), was: last && [lastX - x, lastY - y],
        minor: which === "all" && Boolean(land) && (kind === "wrong" || kind === "name"),
      };
    });
    const places = placeNames(tags, { x: bounds.x + 4, y: bounds.y + 2, w: bounds.w - 8, h: bounds.h - 4 }, [...avoid, ...asleep]);
    this.standing.clear();
    inside.forEach(({ chip: { code }, at }, i) => {
      const placed = places[i], last = kept(code, at), way = old.get(code)?.way ?? [0, 0];
      if (!placed) return;
      const { rect, line } = placed;
      this.standing.set(code, { at, rect, place: tags[i].place, line: Boolean(line), way: last ? [last.x + way[0] - rect.x, last.y + way[1] - rect.y] : [0, 0] });
    });
  }
}

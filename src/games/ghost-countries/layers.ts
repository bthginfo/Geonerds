import { toScreen, type Size, type View } from "./camera";
import { paintLit, paintMarks, paintNight, paperColors, type Marks, type Sheet } from "./night-map";
import type { Land, Plane } from "./plane";

/**
 * The map as three pictures, painted once and then only moved: by night, in the
 * light, and the tapped countries on their own, because they change with every tap.
 * They reach beyond the screen, so that a short way of the finger needs no new painting.
 */

const MARGIN = 0.18;
/** More would cost a phone or a very large screen too much memory. */
const MOST_PIXELS = 4.5e6;
/** Up to this change of size the old picture is good enough while the map still moves. */
const SMALLER = 0.72, LARGER = 1.45;

export type LayerName = "night" | "lit" | "marks";

export class MapLayers {
  private readonly pictures: Record<LayerName, HTMLCanvasElement> = { night: document.createElement("canvas"), lit: document.createElement("canvas"), marks: document.createElement("canvas") };
  private view: View | null = null;
  private size: Size = { width: 0, height: 0 };
  private ratio = 1;
  private marks: Marks | null = null;
  private readonly colors: ReadonlyMap<Land, string>;

  constructor(readonly plane: Plane) { this.colors = paperColors(plane); }

  /** Paints again what needs it. `still`: the map does not move, so it should be sharp. */
  prepare(view: View, screen: Size, ratio: number, marks: Marks, still: boolean) {
    const width = screen.width + 2 * Math.round(screen.width * MARGIN), height = screen.height + 2 * Math.round(screen.height * MARGIN);
    const fits = this.size.width === width && this.size.height === height && this.shows(view, screen, still);
    if (fits && this.marks === marks) return;
    if (!fits) {
      this.size = { width, height };
      this.ratio = Math.min(ratio, Math.sqrt(MOST_PIXELS / (width * height)));
      this.view = view;
      const w = Math.round(width * this.ratio), h = Math.round(height * this.ratio);
      for (const picture of Object.values(this.pictures)) if (picture.width !== w || picture.height !== h) { picture.width = w; picture.height = h; }
      paintNight(this.sheet("night"), this.plane);
      paintLit(this.sheet("lit"), this.plane, this.colors);
    }
    this.marks = marks;
    paintMarks(this.sheet("marks"), this.plane, marks);
  }

  /** Is the picture there still good enough for this view? */
  private shows(view: View, screen: Size, still: boolean): boolean {
    const old = this.view, { width, height } = this.size;
    if (!old) return false;
    if (still) return old.k === view.k && old.cx === view.cx && old.cy === view.cy;
    const scale = view.k / old.k, [x, y] = toScreen(view, screen, [old.cx, old.cy]), w = (width * scale) / 2, h = (height * scale) / 2;
    return scale > SMALLER && scale < LARGER && x - w <= 0 && x + w >= screen.width && y - h <= 0 && y + h >= screen.height;
  }

  private sheet(which: LayerName): Sheet { return { ctx: this.pictures[which].getContext("2d")!, view: this.view!, size: this.size, ratio: this.ratio }; }

  /** Lays a picture on the screen so that it fits the present view. */
  draw(ctx: CanvasRenderingContext2D, which: LayerName, view: View, screen: Size) {
    if (!this.view || (which === "marks" && !this.marks?.size)) return;
    const scale = view.k / this.view.k, w = this.size.width * scale, h = this.size.height * scale;
    const [x, y] = toScreen(view, screen, [this.view.cx, this.view.cy]);
    ctx.drawImage(this.pictures[which], x - w / 2, y - h / 2, w, h);
  }

  /** Gives the memory back at once; Safari would keep it for a while. */
  dispose() { for (const picture of Object.values(this.pictures)) picture.width = picture.height = 0; this.view = null; }
}

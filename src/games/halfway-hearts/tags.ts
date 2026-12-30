import { clamp } from "@/components/globe/math";

/** A paper tag with a name or a distance, pinned to a point of the picture. It lives in the page, so its letters stay sharp. */
export class Tag {
  private readonly element = document.createElement("div");
  private readonly width: number;
  private readonly height: number;
  private side = 0;
  private shown = false;

  constructor(container: HTMLElement, text: string, className: string) {
    this.element.className = className;
    this.element.textContent = text;
    this.element.style.opacity = "0";
    container.append(this.element);
    this.width = this.element.offsetWidth;
    this.height = this.element.offsetHeight;
  }

  /** `side` is -1 above the point and 1 below it; the tag glides from one to the other. */
  place(x: number, y: number, side: number, right: number, visible: boolean, dt: number) {
    this.side = this.shown ? this.side + (side - this.side) * (1 - Math.exp(-9 * dt)) : side;
    this.shown = visible;
    this.element.style.opacity = visible ? "1" : "0";
    const middle = clamp(x, this.width / 2 + 6, Math.max(this.width / 2 + 6, right - this.width / 2 - 6));
    this.element.style.transform = `translate(${(middle - this.width / 2).toFixed(1)}px, ${(y + this.side * (this.height / 2 + 13) - this.height / 2).toFixed(1)}px)`;
  }

  remove() { this.element.remove(); }
}

import { placeNames, type Box, type Stand } from "./labels";

export interface NameTag {
  /** Key of the city. */
  city: string;
  name: string;
  /** Small second line. */
  note?: string;
  tone: "plain" | "right" | "wrong" | "rest";
}

const LOOK: Record<NameTag["tone"], string> = {
  plain: "bg-[#07161f]/85 text-white ring-1 ring-white/20",
  rest: "bg-[#07161f]/85 text-slate-200 ring-1 ring-white/15",
  right: "bg-success text-emerald-950",
  wrong: "bg-danger text-red-950",
};
const SIGN = { right: "M5 13l4 4L19 7", wrong: "M6 6l12 12M18 6L6 18" };

interface Shown extends NameTag { element: HTMLElement; width: number; height: number; offset: { x: number; y: number } | null }

const SVG = "http://www.w3.org/2000/svg";
function sign(tone: "right" | "wrong"): SVGElement {
  const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "h-4 w-4 shrink-0");
  for (const [key, value] of Object.entries({ d: SIGN[tone], fill: "none", stroke: "currentColor", "stroke-width": "3.5", "stroke-linecap": "round", "stroke-linejoin": "round" })) path.setAttribute(key, value);
  svg.append(path);
  return svg;
}
function words({ name, note }: NameTag): HTMLElement {
  const text = document.createElement("span");
  text.className = "min-w-0 whitespace-nowrap";
  text.textContent = name;
  if (note) {
    const line = document.createElement("span");
    line.className = "block text-xs font-medium tabular-nums opacity-85";
    line.textContent = note;
    text.append(line);
  }
  return text;
}

/** Names beside the lanterns as normal page text, so that they stay sharp and can be long. */
export class NameTags {
  private shown: Shown[] = [];
  /** Seconds until the places are looked at again. */
  private wait = 0;
  private visible = false;
  constructor(private readonly container: HTMLElement) {}

  show(tags: NameTag[]) {
    const before = this.shown;
    this.shown = tags.map((tag) => {
      const element = before.find((s) => s.city === tag.city)?.element ?? this.add();
      element.className = `pointer-events-none absolute left-0 top-0 flex max-w-[60vw] items-center gap-1 rounded-xl px-2 py-1 text-[13px] font-semibold leading-tight shadow-lg transition-opacity duration-200 motion-reduce:transition-none ${LOOK[tag.tone]}`;
      element.replaceChildren(...(tag.tone === "right" || tag.tone === "wrong" ? [sign(tag.tone)] : []), words(tag));
      return { ...tag, element, width: element.offsetWidth, height: element.offsetHeight, offset: null };
    });
    for (const { element } of before) if (!this.shown.some((s) => s.element === element)) element.remove();
    this.wait = 0;
  }
  private add() {
    // The answers and the dock say the same in words, so a screen reader does not need these.
    const element = document.createElement("div");
    element.setAttribute("aria-hidden", "true");
    element.style.opacity = "0";
    this.container.append(element);
    return element;
  }

  /** Finds the best places while the globe is still, and follows the lanterns all the time. */
  update(dt: number, moving: boolean, frame: Box | null, where: (city: string) => (Pick<Stand, "x" | "y" | "half" | "tall" | "foot"> & { hidden: boolean }) | null) {
    if (!this.shown.length || !frame) return;
    const spots = this.shown.map((s) => where(s.city));
    this.wait -= dt;
    if (!moving && (this.wait <= 0 || !this.visible)) {
      this.wait = 0.4;
      const stands: Stand[] = [], owners: Shown[] = [];
      this.shown.forEach((s, i) => { const spot = spots[i]; if (spot && !spot.hidden) { stands.push({ ...spot, width: s.width, height: s.height }); owners.push(s); } });
      placeNames(stands, frame).forEach((offset, i) => { owners[i].offset = offset; });
      this.visible = true;
    }
    if (moving) this.visible = false;
    this.shown.forEach((s, i) => {
      const spot = spots[i], seen = spot && !spot.hidden && s.offset && !moving;
      s.element.style.opacity = seen ? "1" : "0";
      if (spot && s.offset) s.element.style.transform = `translate(${(spot.x + s.offset.x - s.width / 2).toFixed(1)}px, ${(spot.y + s.offset.y - s.height / 2).toFixed(1)}px)`;
    });
  }

  /** The city whose name lies under a finger. */
  hit(x: number, y: number, open: string[]): string | null {
    const box = this.container.getBoundingClientRect();
    return this.shown.find((s) => {
      if (!open.includes(s.city) || s.element.style.opacity === "0") return false;
      const r = s.element.getBoundingClientRect();
      return Math.abs(x + box.left - (r.left + r.right) / 2) < r.width / 2 + 6 && Math.abs(y + box.top - (r.top + r.bottom) / 2) < Math.max(22, r.height / 2 + 6);
    })?.city ?? null;
  }

  dispose() { this.shown.forEach((s) => s.element.remove()); this.shown = []; }
}

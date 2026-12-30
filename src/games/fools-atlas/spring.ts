import { DURATION, posesOf, type Pose } from "./poses";
import type { Scene } from "./scene";

/**
 * Plays the return of a prank straight on the drawing, without a render per frame.
 * Everything that can move carries its name in `data-part`. Returns the way to stop it.
 */
export function playSpring(root: HTMLElement, scene: Scene, solved: ReadonlySet<number>, prank: number, done: () => void): () => void {
  const parts = new Map<string, (HTMLElement | SVGElement)[]>(), before = new Map<string, Pose>(), length = DURATION[scene.pranks[prank].kind];
  root.querySelectorAll<HTMLElement | SVGElement>("[data-part]").forEach((element) => { const id = element.dataset.part ?? ""; parts.set(id, [...(parts.get(id) ?? []), element]); });
  const show = (t: number) => {
    for (const [id, pose] of posesOf(scene, (i) => (i === prank ? t : solved.has(i) ? 1 : 0))) {
      const last = before.get(id);
      before.set(id, pose);
      for (const element of parts.get(id) ?? []) for (const key of ["transform", "opacity", "d"] as const) {
        const value = pose[key];
        if (value === undefined || value === last?.[key]) continue;
        if (element instanceof HTMLElement) { if (key !== "d") element.style[key] = String(value); } else element.setAttribute(key, String(value));
      }
    }
  };
  let frame = 0, start = 0, over = false;
  const stop = () => { over = true; cancelAnimationFrame(frame); clearTimeout(timer); };
  const end = () => { if (over) return; stop(); show(1); done(); };
  const step = (now: number) => {
    start ||= now;
    const t = (now - start) / length;
    if (t >= 1) { end(); return; }
    show(t);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  // A page in the background gets no frames; the game goes on all the same.
  const timer = setTimeout(end, length + 700);
  return stop;
}

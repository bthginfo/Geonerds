import type { Spot } from "@/games/jigsaw/region";

/** Fingers, mouse and wheel on the map. */

export interface Gestures {
  /** The pointer is here, pressed or not. */
  move: (at: Spot, pressed: boolean, touch: boolean) => void;
  /** The mouse left the map. */
  leave: () => void;
  drag: (dx: number, dy: number) => void;
  /** Two fingers or the wheel: closer by this factor around this place. */
  zoom: (factor: number, at: Spot) => void;
  tap: (at: Spot, touch: boolean) => void;
}

const STILL_FINGER = 10, STILL_MOUSE = 5;

export function listenTo(element: HTMLElement, on: Gestures): () => void {
  const fingers = new Map<number, Spot>();
  let start: Spot | null = null, moved = false, several = false;
  const place = (event: PointerEvent | WheelEvent): Spot => { const { left, top } = element.getBoundingClientRect(); return [event.clientX - left, event.clientY - top]; };
  const middle = (): { at: Spot; apart: number } => {
    const [a, b] = [...fingers.values()];
    return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], apart: Math.max(12, Math.hypot(a[0] - b[0], a[1] - b[1])) };
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const at = place(event);
    if (!fingers.size) { start = at; moved = false; several = false; } else several = true;
    fingers.set(event.pointerId, at);
    // A pointer that has already gone (a very quick tap) cannot be captured.
    try { element.setPointerCapture(event.pointerId); } catch { /* the tap still counts */ }
    on.move(at, true, event.pointerType !== "mouse");
  };
  const move = (event: PointerEvent) => {
    const at = place(event), touch = event.pointerType !== "mouse", old = fingers.get(event.pointerId);
    if (!old) { if (!touch) on.move(at, false, false); return; }
    if (fingers.size > 1) {
      const before = middle();
      fingers.set(event.pointerId, at);
      const now = middle();
      on.drag(now.at[0] - before.at[0], now.at[1] - before.at[1]);
      on.zoom(now.apart / before.apart, now.at);
      return;
    }
    fingers.set(event.pointerId, at);
    if (!moved && start && Math.hypot(at[0] - start[0], at[1] - start[1]) < (touch ? STILL_FINGER : STILL_MOUSE)) return;
    moved = true;
    if (!several) on.drag(at[0] - old[0], at[1] - old[1]);
    on.move(at, true, touch);
  };
  const up = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    const touch = event.pointerType !== "mouse";
    if (!fingers.size && !moved && !several && start && event.type === "pointerup") on.tap(place(event), touch);
    else if (!fingers.size) on.move(place(event), false, touch);
  };
  const leave = (event: PointerEvent) => { if (event.pointerType === "mouse" && !fingers.size) on.leave(); };
  const wheel = (event: WheelEvent) => { event.preventDefault(); on.zoom(Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.011 : 0.0035)), place(event)); };

  element.addEventListener("pointerdown", down);
  element.addEventListener("pointermove", move);
  element.addEventListener("pointerup", up);
  element.addEventListener("pointercancel", up);
  element.addEventListener("pointerleave", leave);
  element.addEventListener("wheel", wheel, { passive: false });
  return () => {
    element.removeEventListener("pointerdown", down);
    element.removeEventListener("pointermove", move);
    element.removeEventListener("pointerup", up);
    element.removeEventListener("pointercancel", up);
    element.removeEventListener("pointerleave", leave);
    element.removeEventListener("wheel", wheel);
  };
}

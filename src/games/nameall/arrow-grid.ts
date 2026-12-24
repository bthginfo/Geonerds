import { useEffect } from "react";

const DIRECTIONS: Record<string, readonly [number, number] | undefined> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Arrow keys move the focus to the next element in that direction, whatever the number of columns. */
export function useArrowGrid(selector: string, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const direction = DIRECTIONS[event.key];
      if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const items = [...document.querySelectorAll<HTMLElement>(selector)];
      if (!items.length) return;
      event.preventDefault();
      const from = target?.closest<HTMLElement>("[data-cell]");
      if (!from) { items[0].focus({ preventScroll: true }); return; }
      const [x, y] = direction, start = from.getBoundingClientRect();
      let best: HTMLElement | null = null, least = Infinity;
      for (const item of items) {
        const box = item.getBoundingClientRect();
        const dx = box.left + box.width / 2 - start.left - start.width / 2, dy = box.top + box.height / 2 - start.top - start.height / 2;
        const along = dx * x + dy * y;
        if (item === from || along < 4) continue;
        const cost = along + 3 * Math.abs(x ? dy : dx);
        if (cost < least) { least = cost; best = item; }
      }
      best?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selector, active]);
}

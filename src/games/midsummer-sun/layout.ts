import type { Hoop } from "./hoop";

/** Where everything stands on the screen. All sizes in CSS pixels. */

/** Leaves and flowers reach this far beyond the circle of the wreath, in radii. */
const RIM = 0.27;
/** The noon sun and its rays reach this far above the wreath. */
const RAYS = 0.46;
const MAX_RADIUS = 290;
/** Room the answer takes at the lower edge of an upright screen. */
const DOCK = 252;
/** The label with the name of the place and its time. */
const LABEL = 78;

export interface Layout {
  /** The panel stands beside the picture, not on top of it. */
  side: boolean;
  panel: number;
  /** The picture. */
  width: number; height: number;
  radius: number;
  /** Middle of the wreath while the player turns it. */
  x: number; y: number;
  /** Room for the real day, between the label with the time and the answer. */
  show: { top: number; bottom: number };
  labelY: number;
}

export const isSide = (width: number, height: number) => width >= 640 && width / height > 1.15;

/** `top` is the lower edge of the game bar, `card` the height of the question and `foot` that of the buttons on an upright screen. */
export function layoutOf({ width, height, top, card, foot }: { width: number; height: number; top: number; card: number; foot: number }): Layout {
  const side = isSide(width, height), panel = side ? Math.round(Math.min(400, Math.max(312, width * 0.38))) : 0, picture = width - panel;
  const from = side ? top + 6 : top + card, to = side ? height - 6 : height - foot, room = Math.max(120, to - from);
  const tall = 1 + RAYS + 1 + RIM, radius = Math.max(60, Math.min((picture / 2 - 6) / (1 + RIM), room / tall, MAX_RADIUS));
  return {
    side, panel, width: picture, height, radius, x: picture / 2, y: from + (room - radius * tall) / 2 + radius * (1 + RAYS),
    show: { top: top + LABEL, bottom: side ? height - 8 : height - DOCK }, labelY: top + LABEL / 2 + 3,
  };
}

/**
 * The tipped hoop with its sun has to fit between label and answer. If there is
 * too little room, the whole picture is drawn a little smaller.
 */
export function showPlan({ show, radius }: Layout, hoop: Hoop): { zoom: number; horizon: number } {
  const top = hoop.slope * (1 + hoop.level) + hoop.lift, bottom = hoop.slope * (1 - hoop.level) - hoop.lift;
  const up = Math.max(0.95, top + RAYS), down = Math.max(0.6, bottom + RIM), room = show.bottom - show.top;
  const zoom = Math.min(1, Math.max(0.6, room / ((up + down) * radius)));
  return { zoom, horizon: show.top + up * radius * zoom + Math.max(0, room - (up + down) * radius * zoom) / 2 };
}

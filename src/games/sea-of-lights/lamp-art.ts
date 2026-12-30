/** The clay lamp, after the ones on the home page at Diwali (public/season/diwali-lamps.svg). Units: a box of 120 by 106. */
const BOWL = "M17 38C34 45 74 46 97 34L110 29C106 50 86 68 58 68 34 68 19 56 17 38z";
const HOLLOW = "M17 38C34 45 74 46 97 34L110 29C100 28 92 30 84 31 62 27 32 29 17 38z";
const OIL = "M27 37C42 41 72 41 90 33.5 70 30 42 31 27 37z";
const DOTS = "M26 50C44 60 78 58 97 43";
const WAVES = "M34 58q6-6 12 1 6-5 12 1 6-6 12-1 6-6 12-3";
/** Bowl from 17 to 110, middle at about 60, 46. */
const SPAN = 93, MIDDLE = [61, 45], WICK = [104, 25];

/** Where the flame stands, as shares of the lamp's width from its middle. */
export const FLAME: readonly [number, number] = [(WICK[0] - MIDDLE[0]) / SPAN, (WICK[1] - MIDDLE[1]) / SPAN];

/** The lamp without its flame, `width` pixels wide, middle at the origin. A lamp that is out stands in the dark. */
export function drawBowl(ctx: CanvasRenderingContext2D, width: number, lit: boolean) {
  const scale = width / SPAN;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-MIDDLE[0], -MIDDLE[1]);
  ctx.fillStyle = lit ? "rgba(74,22,8,.45)" : "rgba(8,3,34,.6)";
  ctx.beginPath(); ctx.ellipse(62, 68, 44, 7.5, 0, 0, 7); ctx.fill();
  const clay = ctx.createLinearGradient(96, 28, 40, 72);
  if (lit) { clay.addColorStop(0, "#ffab5e"); clay.addColorStop(0.4, "#d9622a"); clay.addColorStop(1, "#8a2f12"); }
  else { clay.addColorStop(0, "#9a5a54"); clay.addColorStop(0.5, "#77404a"); clay.addColorStop(1, "#4a2540"); }
  ctx.fillStyle = clay; ctx.fill(new Path2D(BOWL));
  ctx.fillStyle = lit ? "#6e240d" : "#371a35"; ctx.fill(new Path2D(HOLLOW));
  ctx.fillStyle = lit ? "#ffbf4f" : "#6d3f4d"; ctx.fill(new Path2D(OIL));
  ctx.lineCap = "round";
  // Painted dots and waves only where a screen can show them.
  if (width > 30) {
    ctx.strokeStyle = lit ? "#ffe3a3" : "#b98a8c"; ctx.lineWidth = 3; ctx.setLineDash([0.1, 8]); ctx.stroke(new Path2D(DOTS)); ctx.setLineDash([]);
    if (width > 44) { ctx.strokeStyle = lit ? "#ffe9bd" : "#a5777f"; ctx.lineWidth = 1.7; ctx.stroke(new Path2D(WAVES)); }
  }
  ctx.strokeStyle = lit ? "#fff3d6" : "#d8c9d6"; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(97, 32); ctx.lineTo(WICK[0], WICK[1]); ctx.stroke();
  ctx.restore();
}

const TONGUES = [["#ff8a1c", 1], ["#ffd45c", 0.68], ["#fff8dc", 0.38]] as const;

/** A flame with its foot at x, y. `time` in seconds lets it breathe; pass 0 to keep it still. */
export function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, height: number, time: number, seed: number) {
  const breath = time ? 1 + 0.08 * Math.sin(time * 7 + seed * 3) + 0.05 * Math.sin(time * 17 + seed) : 1;
  const lean = time ? Math.sin(time * 2.3 + seed * 2) * height * 0.08 : 0;
  for (const [color, share] of TONGUES) {
    const h = height * breath * share, w = height * 0.25 * share, tip = lean * share;
    ctx.beginPath();
    ctx.moveTo(x + tip, y - h);
    ctx.bezierCurveTo(x + w * 0.7 + tip * 0.5, y - h * 0.55, x + w * 1.25, y - h * 0.2, x, y + height * 0.06);
    ctx.bezierCurveTo(x - w * 1.25, y - h * 0.2, x - w * 0.7 + tip * 0.5, y - h * 0.55, x + tip, y - h);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

/** Light around a flame, as a picture that is laid over the map again and again. */
export function makeHalo(radius: number, ratio: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), size = Math.ceil(radius * 2 * ratio);
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!, light = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, "rgba(255,214,130,.62)"); light.addColorStop(0.16, "rgba(255,186,88,.36)"); light.addColorStop(0.45, "rgba(255,146,48,.12)"); light.addColorStop(1, "rgba(255,120,30,0)");
  ctx.fillStyle = light; ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** A ring of coloured powder in dots, laid on the ground around the lamps that were tapped. x, y is its middle. */
export function drawPowder(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, grown: number) {
  const count = Math.max(8, Math.round(radius * 0.5)) * 2;
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * Math.PI * 2 + Math.PI / 2, shown = Math.min(1, Math.max(0, grown * 1.6 - (i / count) * 0.6));
    if (!shown) continue;
    const big = i % 2 === 0;
    ctx.beginPath();
    ctx.arc(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius * 0.4, (big ? radius * 0.088 : radius * 0.056) * shown + 0.4, 0, 7);
    ctx.fillStyle = big ? "#ff3f8c" : "#fff1f7";
    ctx.fill();
  }
}

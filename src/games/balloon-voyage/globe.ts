import { loadData } from "./route-data";

type Point = readonly [lng: number, lat: number];
const RAD = Math.PI / 180;

let coasts: Promise<number[][]> | null = null;
export function loadCoasts(): Promise<number[][]> {
  coasts ??= loadData<number[][]>("land");
  coasts.catch(() => { coasts = null; });
  return coasts;
}

/** The small globe: turns with the balloon and shows the way flown so far, never the way ahead. Its rim fills up to the next border. */
export function drawGlobe(canvas: HTMLCanvasElement, size: number, coast: readonly number[][] | null, [lng, lat]: Point, tracks: readonly (readonly Point[])[], leg: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(size * dpr);
  if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d")!, r = size / 2 - 4.5, c = size / 2, sin = Math.sin(lat * RAD), cos = Math.cos(lat * RAD);
  // Orthographic view from straight above; what lies behind the edge is laid onto the edge.
  const project = (x: number, y: number) => {
    const l = (x - lng) * RAD, f = y * RAD, cf = Math.cos(f), a = cf * Math.sin(l), b = cos * Math.sin(f) - sin * cf * Math.cos(l), front = sin * Math.sin(f) + cos * cf * Math.cos(l) > 0, k = front ? 1 : 1 / Math.max(1e-6, Math.hypot(a, b));
    return [c + a * k * r, c - b * k * r, front] as const;
  };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, size, size);
  ctx.save(); ctx.beginPath(); ctx.arc(c, c, r, 0, 7); ctx.clip();
  const sea = ctx.createRadialGradient(c * 0.7, c * 0.6, r * 0.1, c, c, r * 1.1); sea.addColorStop(0, "#6cc0d6"); sea.addColorStop(1, "#1f6a97");
  ctx.fillStyle = sea; ctx.fillRect(0, 0, size, size);
  if (coast) {
    ctx.beginPath();
    for (const ring of coast) {
      let seen = false;
      const points: number[] = [];
      for (let i = 0; i < ring.length; i += 2) { const [x, y, front] = project(ring[i], ring[i + 1]); seen ||= front; points.push(x, y); }
      if (!seen) continue;
      for (let i = 0; i < points.length; i += 2) { if (i) ctx.lineTo(points[i], points[i + 1]); else ctx.moveTo(points[i], points[i + 1]); }
      ctx.closePath();
    }
    ctx.fillStyle = "#f4ead2"; ctx.fill("evenodd");
  }
  const shade = ctx.createRadialGradient(c * 0.75, c * 0.65, r * 0.5, c, c, r * 1.05); shade.addColorStop(0, "rgba(16,20,56,0)"); shade.addColorStop(1, "rgba(16,20,56,.42)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, size, size);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [colour, width] of [["rgba(60,22,14,.5)", 4.2], ["#ff8a3d", 2.4]] as const) {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath();
    for (const track of tracks) { let pen = false; for (const [x0, y0] of track) { const [x, y, front] = project(x0, y0); if (front && pen) ctx.lineTo(x, y); else if (front) ctx.moveTo(x, y); pen = front; } }
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = "#fffaf0"; ctx.beginPath(); ctx.arc(c, c, 3.6, 0, 7); ctx.fill(); ctx.fillStyle = "#e4572e"; ctx.beginPath(); ctx.arc(c, c, 2.3, 0, 7); ctx.fill();
  ctx.lineCap = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,250,240,.3)"; ctx.beginPath(); ctx.arc(c, c, size / 2 - 2.5, 0, 7); ctx.stroke();
  ctx.strokeStyle = "#fffaf0"; ctx.beginPath(); ctx.arc(c, c, size / 2 - 2.5, -Math.PI / 2, Math.PI * (2 * Math.max(0.002, Math.min(1, leg)) - 0.5)); ctx.stroke();
}

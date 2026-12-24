/**
 * The cover picture: a balloon in the Swiss flag over the foothills of the Alps at dawn, on its way to the
 * ring of Italy. Only scripts/build-covers.mjs uses this file, the game never loads it.
 */
import { Envelope, drawBalloon, loadCloth, type Cloth } from "./balloon-art";
import { BALLOON, buildCourse } from "./course";
import { BalloonPainter } from "./painter";
import { drawHoop, drawStar } from "./props";
import { groundAt, loadRoute, type Route } from "./route-data";

export interface CoverAssets { route: Route; wears: Cloth; next: Cloth }

export async function loadAssets(): Promise<CoverAssets> {
  const [route, wears, next] = await Promise.all([loadRoute("luxembourg-valletta"), loadCloth("ch", 6), loadCloth("it", 2)]);
  return { route, wears, next };
}

/** Second of the journey, time of day, and the cut: height units from edge to edge, units below the sea. */
const VIEW = { second: 20, day: 0.025, tall: 78, below: 2 };

export function drawBalloonCover(target: CanvasRenderingContext2D, width: number, height: number, { route, wears, next }: CoverAssets) {
  const canvas = document.createElement("canvas"), painter = new BalloonPainter(canvas, { name: () => "", cloth: () => undefined }, true);
  const unit = height / VIEW.tall, u = Math.min(height, width) / 100, frame = { unit, pps: height * 0.27, base: height - VIEW.below * unit, x: width * 0.37 };
  painter.resize({ width, height, top: 0, bottom: 0, dpr: 1, frame });
  painter.setCourse(buildCourse(route, "cover", "easy"), VIEW.day);
  painter.still(VIEW.second, VIEW.day, (ctx, light) => {
    // The border: a rope up from its post on the ridge, and the ring with the flag of the next country.
    const x = width * 0.665, y = height * 0.365, ry = u * 24, rx = ry * 0.42, tall = ry * 2.02, wide = tall * 0.62, foot = frame.base - groundAt(route, VIEW.second + (x - frame.x) / frame.pps) * unit;
    ctx.strokeStyle = "rgba(255,250,240,.85)"; ctx.lineWidth = u * 0.5; ctx.setLineDash([u * 1.8, u * 1.4]);
    ctx.beginPath(); ctx.moveTo(x, y - ry); ctx.lineTo(x, -u); ctx.moveTo(x, y + ry); ctx.lineTo(x, foot); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? "#d6453d" : "#fbf5e9"; ctx.fillRect(x - u * 0.45, foot - u * 1.1 * (i + 0.6), u * 0.9, u * 1.12); }
    ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.clip();
    ctx.drawImage(next.picture, x - wide / 2, y - tall / 2, wide, tall);
    const shade = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
    shade.addColorStop(0, "rgba(255,255,255,.28)"); shade.addColorStop(0.5, "rgba(255,255,255,0)"); shade.addColorStop(1, "rgba(30,24,60,.3)");
    ctx.fillStyle = shade; ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2); ctx.restore();
    drawHoop(ctx, x, y, rx, ry, 0, u * 2.6); drawHoop(ctx, x, y, rx, ry, 1, u * 2.6);

    const scale = (u * 52) / BALLOON.tall, envelope = new Envelope();
    envelope.resize(scale); envelope.dress(wears);
    drawBalloon(ctx, envelope, { x: frame.x, y: height * 0.35 + BALLOON.centre * scale, scale, swing: -0.08, heat: 0.8, burning: true, night: 0, now: 0.4, tint: light.tint });
    [[0.52, 0.53], [0.553, 0.485], [0.777, 0.3], [0.81, 0.262]].forEach(([sx, sy], i) => drawStar(ctx, width * sx, height * sy, u * 2.8, 0.2 - i * 0.12, 0));
  });
  target.drawImage(canvas, 0, 0, width, height);
}

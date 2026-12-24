/**
 * The cover picture: Italy as a relief model seen from the south, with ball,
 * flag and putt. Only scripts/build-covers.mjs uses this file, the game never
 * loads it.
 */
import { buildCourse, type Course, type CourseFile } from "./physics";
import { calm, enlarge, newCanvas, paintTerrain, trace, type Pause } from "./terrain";
import { Spin, circle, drawBall, drawCup, drawFlag, flagArt, type FlagArt } from "./sprites";

export interface CoverAssets { course: Course; flag: FlagArt }

const picture = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error(`${url} is missing`)); image.src = url; });

export async function loadAssets(): Promise<CoverAssets> {
  const [file, flag] = await Promise.all([fetch("/golf/ita.json").then((response) => response.json() as Promise<CourseFile>), picture("/flags-true/it.svg")]);
  return { course: buildCourse(file), flag: flagArt(flag) };
}

/** Where the camera looks (course units), how much it sees across, how flat it looks and how much larger the front is. */
const CAMERA = { x: 508, y: 368, span: 630, tilt: 0.72, depth: 1.75 };
/** Heights in course units: the coast above the sea, the neighbours, and a mountain of 1,000 m above the coast. */
const SLAB = 7, NEIGHBOUR = 2.2, KILOMETRE = 12;
const BALL = { x: 640, y: 474 }, CUP = { x: 472, y: 338 };

type Rgb = [number, number, number];

/** The game does this work in small steps; here it may take its time. */
function whole<T>(work: Generator<Pause, T>): T { for (;;) { const step = work.next(); if (step.done) return step.value; } }

export function drawGolfCover(ctx: CanvasRenderingContext2D, width: number, height: number, { course, flag }: CoverAssets) {
  // ── The model ──
  const texel = 5, levels = [whole(paintTerrain(course, texel, "meadow", true)).canvas];
  for (let i = 0; i < 2; i++) { const from = levels[i], to = newCanvas(from.width / 2, from.height / 2), c = to.getContext("2d")!; c.imageSmoothingQuality = "high"; c.drawImage(from, 0, 0, to.width, to.height); levels.push(to); }
  const pixels = levels.map((canvas) => ({ w: canvas.width, h: canvas.height, data: canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data }));
  // Red is the country, green its neighbours.
  const maskCanvas = newCanvas(course.w * texel, course.h * texel), m = maskCanvas.getContext("2d")!;
  m.fillStyle = "#000"; m.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
  m.setTransform(texel, 0, 0, texel, 0, 0);
  m.fillStyle = "#0f0"; m.fill(trace(course.near), "evenodd");
  m.fillStyle = "#f00"; m.fill(trace(course.land), "evenodd");
  const mask = m.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data, mw = maskCanvas.width, mh = maskCanvas.height;
  // Near the sea the hills run out, so that the beach lies flat.
  const shoreCanvas = newCanvas(course.w, course.h), b = shoreCanvas.getContext("2d", { willReadFrequently: true })!;
  b.filter = "blur(4px)";
  b.lineWidth = 17; b.lineJoin = b.lineCap = "round"; b.strokeStyle = "#000";
  b.stroke(trace(course.edges.shores, false));
  const beach = b.getImageData(0, 0, course.w, course.h).data;
  const calmBy = (x: number, y: number) => {
    const u = Math.min(course.w - 1.001, Math.max(0, x - 0.5)), v = Math.min(course.h - 1.001, Math.max(0, y - 0.5)), c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r, i = (r * course.w + c) * 4 + 3, j = i + course.w * 4;
    return 1 - ((beach[i] * (1 - fx) + beach[i + 4] * fx) * (1 - fy) + (beach[j] * (1 - fx) + beach[j + 4] * fx) * fy) / 255;
  };
  const { relief } = course, fine = 4, { values, W: rw, H: rh } = whole(enlarge(whole(calm(relief.metres, relief.w, relief.h, 0.45)), relief.w, relief.h, fine)), dense = fine / relief.step;

  const metresAt = (x: number, y: number) => {
    const u = Math.min(rw - 1.001, Math.max(0, (x - relief.x) * dense)), v = Math.min(rh - 1.001, Math.max(0, (y - relief.y) * dense)), c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r, i = r * rw + c;
    return Math.max(0, (values[i] * (1 - fx) + values[i + 1] * fx) * (1 - fy) + (values[i + rw] * (1 - fx) + values[i + rw + 1] * fx) * fy);
  };
  const heightOf = (x: number, y: number) => {
    const pu = Math.min(mw - 1, Math.max(0, Math.round(x * texel))), pv = Math.min(mh - 1, Math.max(0, Math.round(y * texel))), spot = (pv * mw + pu) * 4;
    if (mask[spot] < 128) return mask[spot + 1] > 127 ? NEIGHBOUR : 0;
    return SLAB + (metresAt(x, y) / 1000) ** 0.86 * KILOMETRE * calmBy(x, y);
  };
  const colourOf = (x: number, y: number, perPixel: number): Rgb => {
    const level = perPixel > 1 / texel * 3 ? 2 : perPixel > 1 / texel * 1.4 ? 1 : 0, { w, h, data } = pixels[level], k = texel / 2 ** level;
    const u = Math.min(w - 1.001, Math.max(0, x * k - 0.5)), v = Math.min(h - 1.001, Math.max(0, y * k - 0.5)), c = Math.floor(u), r = Math.floor(v), fx = u - c, fy = v - r, i = (r * w + c) * 4, j = i + w * 4;
    const mix = (o: number) => (data[i + o] * (1 - fx) + data[i + 4 + o] * fx) * (1 - fy) + (data[j + o] * (1 - fx) + data[j + 4 + o] * fx) * fy;
    return [mix(0), mix(1), mix(2)];
  };

  // ── The camera: upright like a view camera, so that poles stay vertical ──
  const fineness = 2, W = width * fineness, H = height * fineness;
  const camera = (w: number, h: number) => {
    const scale = w / CAMERA.span, horizon = -h / (CAMERA.depth - 1), above = (h / 2 - horizon) / scale, middle = above / CAMERA.tilt, focal = scale * middle;
    return { horizon, above, middle, focal, project: (x: number, y: number, up = 0) => { const z = middle + CAMERA.y - y; return { x: w / 2 + (focal * (x - CAMERA.x)) / z, y: horizon + (focal * (above - up)) / z, scale: focal / z }; } };
  };
  const eye = camera(W, H), image = ctx.createImageData(W, H), out = image.data, depths = new Float32Array(W * H);
  const put = (p: number, [r, g, b]: Rgb, z: number) => { out[p * 4] = r; out[p * 4 + 1] = g; out[p * 4 + 2] = b; out[p * 4 + 3] = 255; depths[p] = z; };
  for (let sx = 0; sx < W; sx++) {
    let free = H, before = 0;
    for (let sy = H * 1.16; sy > -1 && free > 0; sy -= 0.8) {
      const z = (eye.focal * eye.above) / (sy - eye.horizon), x = CAMERA.x + (z * (sx + 0.5 - W / 2)) / eye.focal, y = CAMERA.y + eye.middle - z;
      const up = heightOf(x, y), at = eye.horizon + (eye.focal * (eye.above - up)) / z;
      const top = Math.max(0, Math.round(at));
      // The cut edge of the model, where the country or its neighbours rise.
      if ((up > NEIGHBOUR && before <= NEIGHBOUR) || (up > 0 && before === 0)) {
        const own = up > NEIGHBOUR, unit = eye.focal / z;
        for (let py = top; py < free; py++) { const t = Math.min(1, (py - at) / unit / SLAB); put(py * W + sx, own ? [206 - 88 * t, 162 - 80 * t, 106 - 52 * t] : [136 - 30 * t, 160 - 30 * t, 150 - 24 * t], z); }
        free = Math.min(free, top);
      }
      if (top < free) {
        const colour = colourOf(x, y, z / eye.focal), high = up > NEIGHBOUR ? metresAt(x, y) : 0;
        if (high > 1700) { const k = Math.min(1, (high - 1700) / 900) * 0.8, light = Math.min(1.12, (colour[0] + colour[1] + colour[2]) / 420); for (let i = 0; i < 3; i++) colour[i] += (Math.min(255, [226, 236, 244][i] * light) - colour[i]) * k; }
        for (let py = top; py < free; py++) put(py * W + sx, colour, z);
        free = top;
      }
      before = up;
    }
  }
  const model = newCanvas(W, H);
  model.getContext("2d")!.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(model, 0, 0, width, height);

  // ── What stands on it ──
  const view = camera(width, height), size = width / 960;
  const place = (x: number, y: number) => view.project(x, y, heightOf(x, y));
  const seen = (x: number, y: number) => { const p = place(x, y), z = view.middle + CAMERA.y - y, px = Math.round(p.x * fineness), py = Math.round(p.y * fineness) - 3; return px >= 0 && py >= 0 && px < W && py < H && depths[py * W + px] > z * 0.985; };
  // The fence, farthest rails first.
  const panels: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
  for (const line of course.edges.fences) {
    const posts: { x: number; y: number }[] = [];
    let rest = 0;
    for (let i = 2; i < line.length; i += 2) {
      const dx = line[i] - line[i - 2], dy = line[i + 1] - line[i - 1], length = Math.hypot(dx, dy);
      let at = rest;
      for (; at <= length; at += 5) posts.push({ x: line[i - 2] + (dx * at) / length, y: line[i - 1] + (dy * at) / length });
      rest = at - length;
    }
    for (let i = 1; i < posts.length; i++) panels.push({ a: posts[i - 1], b: posts[i] });
  }
  ctx.lineCap = "round";
  for (const { a, b } of panels.sort((p, q) => p.a.y - q.a.y)) {
    if (!seen(a.x, a.y)) continue;
    const p = place(a.x, a.y), q = place(b.x, b.y), w = 1.35 * p.scale, h = 4.6 * p.scale;
    if (seen(b.x, b.y) && Math.abs(p.y - q.y) < 8 * p.scale) for (const up of [0.35, 0.72]) {
      ctx.lineWidth = 0.75 * p.scale; ctx.strokeStyle = up > 0.5 ? "#ffffff" : "#dfe8e4";
      ctx.beginPath(); ctx.moveTo(p.x, p.y - h * up); ctx.lineTo(q.x, q.y - 4.6 * q.scale * up); ctx.stroke();
    }
    ctx.fillStyle = "rgba(24,52,56,.3)"; ctx.fillRect(p.x, p.y - h, w, h);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  }

  // Light from the upper left, a little dusk in the far corner.
  const light = ctx.createRadialGradient(width * 0.3, height * 0.1, 0, width * 0.42, height * 0.4, width * 0.78);
  light.addColorStop(0, "rgba(255,250,226,.2)");
  light.addColorStop(0.45, "rgba(255,250,226,0)");
  light.addColorStop(1, "rgba(4,34,52,.36)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);

  // The putt: a smooth curve over the hills, dots at equal distances on the picture.
  const cup = place(CUP.x, CUP.y), ball = place(BALL.x, BALL.y), bend = { x: (BALL.x + CUP.x) / 2 + 22, y: (BALL.y + CUP.y) / 2 - 36 };
  const curve = Array.from({ length: 121 }, (_, i) => { const t = i / 120, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t, x = a * BALL.x + b * bend.x + c * CUP.x, y = a * BALL.y + b * bend.y + c * CUP.y; return { x, y, up: heightOf(x, y) }; });
  const way = curve.map(({ x, y }, i) => { const around = curve.slice(Math.max(0, i - 14), i + 15); return view.project(x, y, around.reduce((sum, p) => sum + p.up, 0) / around.length); });
  ctx.save();
  ctx.translate(cup.x, cup.y);
  ctx.scale(1, CAMERA.tilt);
  drawCup(ctx, 0, 0, 16 * size);
  ctx.restore();
  ctx.lineCap = "round"; ctx.lineWidth = 8 * size; ctx.strokeStyle = "rgba(9,40,44,.22)";
  ctx.beginPath(); ctx.moveTo(cup.x, cup.y); ctx.lineTo(cup.x + 62 * size, cup.y + 30 * size); ctx.stroke();
  let gone = 0, next = 52 * size;
  const total = way.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - way[i - 1].x, p.y - way[i - 1].y) : 0), 0);
  for (let i = 1; i < way.length; i++) {
    gone += Math.hypot(way[i].x - way[i - 1].x, way[i].y - way[i - 1].y);
    if (gone < next || gone > total - 24 * size) continue;
    next += 21 * size;
    const r = (6.4 - 2.6 * (gone / total)) * size;
    ctx.fillStyle = "rgba(9,40,44,.42)"; circle(ctx, way[i].x, way[i].y + 0.8 * size, r + 1.8 * size); ctx.fill();
    ctx.fillStyle = "#ffffff"; circle(ctx, way[i].x, way[i].y, r); ctx.fill();
  }
  drawFlag(ctx, cup.x, cup.y, 4.7 * size, flag, 0.55, 1, 1, false);
  const spin = new Spin();
  spin.roll(0.7, -0.4);
  drawBall(ctx, ball.x, ball.y - 18 * size, 29 * size, spin);
}

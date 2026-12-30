/**
 * Draws the schematic map of the game: `node src/games/journey-home/tools/build-map.mjs`
 * writes map-data.ts. With `--preview <folder>` it also saves pictures of both maps.
 *
 * In the east of China the big cities lie so close together that no finger could
 * hit them on a phone. So the land grows where the cities crowd, the way a map
 * of an underground railway does, and the cities keep their distance while their
 * directions stay true. Outlines: Natural Earth.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const { feature } = require("topojson-client");
const { geoConicEqualArea } = await import(require.resolve("d3-geo").replace(/dist.*$/, "src/index.js"));
const { STATIONS, LINES } = await import("../network.ts");
const { VIA, NAME_WIDTHS } = await import("./map-input.mjs");

/** Two maps: for a phone held upright and for everything wider than high. */
const LAYOUTS = {
  tall: { w: 360, h: 408, gap: 55, soft: 43, steps: 700 },
  wide: { w: 560, h: 390, gap: 54, soft: 38, steps: 700 },
};
/** How much of the neighbours is kept around the map: the picture is often larger than the map in it. */
const FRAME = 170;
const EDGE = 8, FONT = 12, LABEL_H = 13, DISC = 8.5;

const world = JSON.parse(readFileSync(`${root}public/geo/countries-50m.json`, "utf8"));
const byId = new Map(feature(world, world.objects.countries).features.map((f) => [String(f.id).padStart(3, "0"), f]));
const projection = geoConicEqualArea().parallels([25, 47]).rotate([-105, 0]).center([0, 36]).scale(1000).translate([0, 0]);
const n = STATIONS.length, idx = Object.fromEntries(STATIONS.map((s, i) => [s.id, i]));
const TRUE = STATIONS.map((s) => projection([s.at[1], s.at[0]]));
/** Too close to its neighbour to move the land along with it. */
const QUIET = new Set([idx.shenzhen, idx.hongkong]);
/** How strongly a station holds on to its place on the land; the far west stays where it is, or the map would lose its shape. */
const HOLD = STATIONS.map((s) => ({ urumqi: 0.12, lhasa: 0.12, xining: 0.03, harbin: 0.05, changchun: 0.03, haikou: 0.02 })[s.id] ?? 0.004);

const areaOf = (ring) => Math.abs(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
/** The outer rings of a country as projected points, with long edges cut into short ones. */
function ringsOf(id, keep, smallest) {
  const { type, coordinates } = byId.get(id).geometry;
  return (type === "Polygon" ? [coordinates] : coordinates).map((polygon) => polygon[0]).filter(keep).map((ring) => {
    const pts = ring.map((c) => projection(c)), out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10));
      for (let k = 0; k < m; k++) out.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]);
    }
    return cut(out, 5, 8);
  }).filter((ring) => areaOf(ring) > smallest);
}
const NEIGHBOURS = ["496", "643", "398", "417", "762", "004", "586", "356", "524", "064", "050", "104", "418", "704", "764", "116", "608", "158", "408", "410", "392", "860"];
const around = (ring) => ring.some(([x, y]) => x > 45 && x < 165 && y > -8 && y < 72);

const bbox = (pts) => pts.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);
const direction = (i, j) => { const dx = TRUE[j][0] - TRUE[i][0], dy = TRUE[j][1] - TRUE[i][1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

/** The pairs whose direction has to stay true: every station with its six nearest, and every line. */
const PAIRS = (() => {
  const pairs = new Map(), put = (i, j) => pairs.set(`${Math.min(i, j)},${Math.max(i, j)}`, [Math.min(i, j), Math.max(i, j)]);
  const far = (i, j) => Math.hypot(TRUE[i][0] - TRUE[j][0], TRUE[i][1] - TRUE[j][1]);
  for (let i = 0; i < n; i++) for (const j of [...Array(n).keys()].filter((k) => k !== i).sort((a, b) => far(i, a) - far(i, b)).slice(0, 6)) put(i, j);
  for (const [a, b] of LINES) put(idx[a], idx[b]);
  // A line holds its direction five times as firmly as a mere neighbour; in the narrow corners some need even more.
  const firm = { "shenyang-dalian": 2.5, "guangzhou-shenzhen": 1.6, "xiamen-shenzhen": 1.6, "fuzhou-xiamen": 1.6 };
  const lines = new Map(LINES.map(([a, b]) => [`${Math.min(idx[a], idx[b])},${Math.max(idx[a], idx[b])}`, 5 * (firm[`${a}-${b}`] ?? 1)]));
  return [...pairs].map(([key, [i, j]]) => [i, j, lines.get(key) ?? 1]);
})();

/** Solves A x = B for two right sides at once. */
function solve(A, B) {
  const m = A.length, M = A.map((row, i) => [...row, B[i][0], B[i][1]]);
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < m; r++) { const f = M[r][c] / M[c][c]; if (f) for (let k = c; k < m + 2; k++) M[r][k] -= f * M[c][k]; }
  }
  const X = Array.from({ length: m }, () => [0, 0]);
  for (let r = m - 1; r >= 0; r--) for (const k of [0, 1]) { let s = M[r][m + k]; for (let c = r + 1; c < m; c++) s -= M[r][c] * X[c][k]; X[r][k] = s / M[r][r]; }
  return X;
}
const bell = (d2, sigma) => Math.exp(-d2 / (2 * sigma * sigma));
/** One small smooth step of the whole sheet that moves the stations by `moves`. Small steps never fold the paper. */
function flow(stations, moves, sigma, stiffness, points) {
  const at = stations.map((p) => [...p]);
  const weights = solve(at.map((a, i) => at.map((b, j) => bell((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, sigma) + (i === j ? stiffness : 0))), moves);
  for (const p of points) {
    let vx = 0, vy = 0;
    for (let i = 0; i < n; i++) { const g = bell((p[0] - at[i][0]) ** 2 + (p[1] - at[i][1]) ** 2, sigma); vx += weights[i][0] * g; vy += weights[i][1] * g; }
    p[0] += vx; p[1] += vy;
  }
}
/** Turns a pair back to its true direction; a small error is left alone. */
function turn(P, F, strength, tolerance) {
  for (const [i, j, weight] of PAIRS) {
    const t = direction(i, j), dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], l = Math.hypot(dx, dy), cross = (dx * t[1] - dy * t[0]) / l;
    const k = strength * weight * Math.max(0, Math.abs(cross) - tolerance) * Math.sign(cross);
    F[j][0] -= (dy / l) * k; F[j][1] += (dx / l) * k; F[i][0] += (dy / l) * k; F[i][1] -= (dx / l) * k;
  }
}

function build({ w, h, gap, soft, steps }) {
  const china = [...ringsOf("156", (ring) => !ring.every((c) => c[1] < 17.5), 25), ...ringsOf("344", () => true, 25), ...ringsOf("446", () => true, 25)];
  const near = NEIGHBOURS.flatMap((id) => ringsOf(id, around, 60).map((ring) => ({ id, ring })));
  const land = china.flat(), S = TRUE.map((p) => [...p]), rest = near.flatMap((q) => q.ring), all = [...land, ...S];
  const fit = (more = []) => {
    const [x0, y0, x1, y1] = bbox(land), sx = (w - 2 * EDGE) / (x1 - x0), sy = (h - 2 * EDGE) / (y1 - y0);
    for (const p of [...all, ...more]) { p[0] = EDGE + (p[0] - x0) * sx; p[1] = EDGE + (p[1] - y0) * sy; }
  };
  fit(rest);
  const before = land.map((p) => [...p]);
  // 1. The land grows where the cities crowd.
  for (let step = 0; step < steps; step++) {
    const F = S.map(() => [0, 0]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (QUIET.has(i) || QUIET.has(j)) continue;
      const d = Math.hypot(S[j][0] - S[i][0], S[j][1] - S[i][1]);
      if (d >= soft) continue;
      const push = (soft - d) / soft, t = direction(i, j);
      F[i][0] -= t[0] * push; F[i][1] -= t[1] * push; F[j][0] += t[0] * push; F[j][1] += t[1] * push;
    }
    turn(S, F, 0.25, 0);
    const scale = Math.min(1, 0.9 / Math.max(...F.map((f) => Math.hypot(...f)), 1e-6));
    flow(S, F.map((f) => [f[0] * scale, f[1] * scale]), 85 - (40 * step) / steps, 0.6, all);
    fit();
  }
  // 2. The stations take their distance.
  const home = S.map((p) => [...p]), P = S.map((p) => [...p]);
  for (let step = 0; step < 9000; step++) {
    const F = P.map((p, i) => [(home[i][0] - p[0]) * HOLD[i], (home[i][1] - p[1]) * HOLD[i]]);
    turn(P, F, 3, 0.1);
    for (const [a, b] of LINES) for (let k = 0; k < n; k++) { // lines keep away from stations they do not serve
      const i = idx[a], j = idx[b];
      if (k === i || k === j) continue;
      const vx = P[j][0] - P[i][0], vy = P[j][1] - P[i][1], t = Math.max(0, Math.min(1, ((P[k][0] - P[i][0]) * vx + (P[k][1] - P[i][1]) * vy) / (vx * vx + vy * vy)));
      const dx = P[k][0] - P[i][0] - vx * t, dy = P[k][1] - P[i][1] - vy * t, d = Math.hypot(dx, dy) || 0.01, f = (Math.max(0, 25 - d) * 0.2) / d;
      F[k][0] += dx * f; F[k][1] += dy * f; F[i][0] -= dx * f * (1 - t); F[i][1] -= dy * f * (1 - t); F[j][0] -= dx * f * t; F[j][1] -= dy * f * t;
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      const t = direction(i, j), push = (gap - d) * (QUIET.has(i) && QUIET.has(j) ? 3 : 1.5), ux = 0.5 * t[0] + (0.5 * dx) / d, uy = 0.5 * t[1] + (0.5 * dy) / d;
      F[i][0] -= ux * push; F[i][1] -= uy * push; F[j][0] += ux * push; F[j][1] += uy * push;
    }
    for (let i = 0; i < n; i++) {
      const p = P[i], m = 17, f = F[i];
      f[0] += 2 * (Math.max(0, m - p[0]) - Math.max(0, p[0] - (w - m))); f[1] += 2 * (Math.max(0, m - p[1]) - Math.max(0, p[1] - (h - m)));
      const c = Math.min(1, 1.5 / (Math.hypot(...f) || 1)) * 0.5;
      p[0] += f[0] * c; p[1] += f[1] * c;
    }
  }
  // 3. The land follows them, so that Shanghai still lies on the coast.
  for (let step = 0; step < 90; step++) flow(S, S.map((p, i) => (QUIET.has(i) ? [0, 0] : [(P[i][0] - p[0]) * 0.12, (P[i][1] - p[1]) * 0.12])), 34, 0.45, all);
  // Hainan is small on the map, but a city has to fit on it.
  const [hx, hy] = S[idx.haikou], island = china.find((ring) => areaOf(ring) < 4000 && ring.some((p) => Math.hypot(p[0] - hx, p[1] - hy) < 16));
  island.isle = true;
  for (const p of island) { p[0] = hx + (p[0] - hx) * 1.3; p[1] = hy + (p[1] - hy) * 1.3; }
  fit(P);
  // The neighbours are carried along by the nearest stretch of the border, so that they keep their shape.
  for (const p of rest) {
    let sum = 0, x = 0, y = 0;
    before.forEach((q, i) => { const weight = 1 / ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + 0.01) ** 1.5; sum += weight; x += (land[i][0] - q[0]) * weight; y += (land[i][1] - q[1]) * weight; });
    p[0] += x / sum; p[1] += y / sum;
  }
  return { w, h, china, near, P, S };
}

/** Scissors do not follow every bay: points at even steps, then smoothed. */
function cut(ring, step = 1.5, rounds = 12) {
  let out = [ring[0]], rest = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let at = step - rest;
    while (at < l) { out.push([a[0] + ((b[0] - a[0]) * at) / l, a[1] + ((b[1] - a[1]) * at) / l]); at += step; }
    rest = l - (at - step);
  }
  for (let s = 0; s < rounds; s++) out = out.map((p, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  return out;
}
const PAD = 14, FINE = 4;
const pathOf = (rings) => rings.map((ring) => `M${ring.map((p) => p.map((v) => v.toFixed(2)).join(",")).join("L")}Z`).join("");
/** Paints shapes white on black, blurs them and follows their edge: rings of points with round corners. */
async function trace(w, h, shapes, blur) {
  const k = FINE, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${(w + 2 * PAD) * k}" height="${(h + 2 * PAD) * k}" viewBox="${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}"><rect x="${-PAD}" y="${-PAD}" width="100%" height="100%" fill="#000"/>${shapes}</svg>`;
  const { data, info } = await require("sharp")(Buffer.from(svg)).greyscale().blur(blur * k).raw().toBuffer({ resolveWithObject: true });
  const value = (x, y) => (x < 0 || y < 0 || x >= info.width || y >= info.height ? 0 : data[(y * info.width + x) * info.channels]) - 127.5;
  // Marching squares: every cell the edge crosses gives a short piece; the pieces are joined to rings.
  const step = 3, next = new Map(), at = new Map();
  for (let y = 0; y < info.height; y += step) for (let x = 0; x < info.width; x += step) {
    const c = [[x, y], [x + step, y], [x + step, y + step], [x, y + step]], v = c.map(([a, b]) => value(a, b)), cuts = [];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (v[e] > 0 === v[f] > 0) continue;
      const t = v[e] / (v[e] - v[f]), [p, q] = [c[e], c[f]], key = [p, q].map((o) => o.join("_")).sort().join("|");
      at.set(key, [(p[0] + (q[0] - p[0]) * t + 0.5) / k - PAD, (p[1] + (q[1] - p[1]) * t + 0.5) / k - PAD]); cuts.push([key, v[e] > 0]); }
    for (let i = 0; i < cuts.length; i += 2) { const [a, b] = [cuts[i], cuts[i + 1]]; if (a[1]) next.set(a[0], b[0]); else next.set(b[0], a[0]); }
  }
  const rings = [];
  while (next.size) { const start = next.keys().next().value, ring = []; for (let key = start; next.has(key);) { ring.push(at.get(key)); const to = next.get(key); next.delete(key); key = to; } if (areaOf(ring) > 60) rings.push(ring); }
  return rings;
}
/**
 * The outline as scissors would cut it: made wider and narrower again, which
 * closes slits too narrow for a blade, with land under every station.
 */
async function paper({ w, h, china, P }) {
  const more = 3.2;
  const land = [["shenzhen", "hongkong", 0, 19], ["shenyang", "dalian", 0.45, 20]].map(([a, b, from, width]) => {
    const [A, B] = [P[idx[a]], P[idx[b]]];
    return `<path d="M${A[0] + (B[0] - A[0]) * from},${A[1] + (B[1] - A[1]) * from}L${B}" stroke="#fff" stroke-width="${width + 2 * more}" stroke-linecap="round"/>`;
  }).join("");
  const wide = await trace(w, h, `<path d="${pathOf(china.filter((ring) => !ring.isle))}" fill="#fff" stroke="#fff" stroke-width="${1 + 2 * more}"/>${land}${P.filter((_, i) => i !== idx.haikou).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${12.5 + more}" fill="#fff"/>`).join("")}`, 0.5);
  // Hainan is an island: a strait stays open all around it.
  const [hx, hy] = P[idx.haikou], isle = pathOf(china.filter((ring) => ring.isle)), dot = (extra) => `<circle cx="${hx}" cy="${hy + 2}" r="${12.5 + extra}" fill="${extra ? "#000" : "#fff"}"/>`;
  const hainan = `<path d="${isle}" fill="#000" stroke="#000" stroke-width="13"/>${dot(6.5)}<path d="${isle}" fill="#fff"/>${dot(0)}`;
  return trace(w, h, `<path d="${pathOf(wide)}" fill="#fff" stroke="#000" stroke-width="${2 * more}"/>${hainan}`, 2.3);
}
/** Leaves out points that a smooth curve through the others does not miss (Visvalingam). */
function thin(ring, smallest) {
  const pts = ring.map((p) => [...p]);
  const tri = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  for (;;) {
    let at = -1, least = smallest;
    for (let i = 0; i < pts.length; i++) { const v = tri(pts[(i + pts.length - 1) % pts.length], pts[i], pts[(i + 1) % pts.length]); if (v < least) { least = v; at = i; } }
    if (at < 0 || pts.length < 5) return pts;
    pts.splice(at, 1);
  }
}

/** How far a line leaves the straight way, as a share of its length, from a town it really passes. */
function bendOf([a, b]) {
  const via = VIA[`${a}-${b}`];
  if (!via) return 0;
  const A = TRUE[idx[a]], B = TRUE[idx[b]], V = projection([via[1], via[0]]), dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy;
  const side = (dx * (V[1] - A[1]) - dy * (V[0] - A[0])) / l2;
  return Math.sign(side) * Math.min(0.17, Math.max(0.045, Math.abs(side)));
}
/** Points along a line; its control point lies twice the bend beside the middle. */
export function curve(a, b, bend, steps = 24) {
  const cx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bend * 2, cy = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend * 2;
  return Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps, u = 1 - t; return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]; });
}

/** Places for the names: away from lines, stations and each other. */
function labels({ w, h, P }, bends) {
  const boxes = P.map((p, i) => {
    const width = NAME_WIDTHS[STATIONS[i].id] * FONT, out = [];
    for (let k = 0; k < 48; k++) {
      const angle = (k / 48) * 2 * Math.PI, ux = Math.cos(angle), uy = Math.sin(angle);
      for (let t = 0, found = 0; t <= 2 && found < 3; t += 0.04) {
        const ox = ux * (width / 2 + DISC + 4) * t, oy = uy * (LABEL_H / 2 + DISC + 4) * t;
        const nx = Math.max(0, Math.abs(ox) - width / 2), ny = Math.max(0, Math.abs(oy) - LABEL_H / 2);
        if (Math.hypot(nx, ny) < DISC + 1.5) continue;
        const box = [p[0] + ox - width / 2, p[1] + oy - LABEL_H / 2, p[0] + ox + width / 2, p[1] + oy + LABEL_H / 2];
        if (box[0] < 3 || box[1] < 2 || box[2] > w - 3 || box[3] > h - 2) break;
        out.push({ i, ox, oy, box, cost: 0 });
        found++; // the nearest place in this direction and two a little further out
        t += 0.1;
      }
    }
    return out;
  });
  const dots = LINES.map(([a, b], k) => curve(P[idx[a]], P[idx[b]], bends[k], 60));
  const outside = (box, x, y) => Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));
  for (const c of boxes.flat()) {
    const own = outside(c.box, P[c.i][0], P[c.i][1]);
    for (let j = 0; j < n; j++) if (j !== c.i) {
      const d = outside(c.box, P[j][0], P[j][1]);
      if (d < DISC + 1.5) c.cost += 400;
      if (d < own + 8) c.cost += 40 + 25 * (own + 8 - d); // it would look like the name of the other city
    }
    for (const line of dots) for (const [x, y] of line) { const d = outside(c.box, x, y); if (d < 3.5) c.cost += 0.5 * (3.5 - d); }
    c.cost += 0.05 * Math.hypot(c.ox, c.oy * 2.2);
  }
  const overlap = (a, b) => { const x = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]) + 3.5, y = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]) + 1; return x > 0 && y > 0 ? 400 + 6 * x * y : 0; };
  let state = 7;
  const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
  const start = boxes.map((list) => list.reduce((a, b) => (b.cost < a.cost ? b : a))), pick = [...start];
  const share = (c) => c.cost + pick.reduce((sum, other, j) => (j === c.i ? sum : sum + overlap(c, other)), 0);
  const total = () => pick.reduce((sum, c) => sum + c.cost, 0) + pick.reduce((sum, c, i) => sum + pick.slice(i + 1).reduce((s, d) => s + overlap(c, d), 0), 0);
  let best = [...pick], least = total();
  for (let round = 0; round < 6; round++) {
    start.forEach((c, i) => { pick[i] = c; });
    for (let step = 0; step < 500000; step++) {
      const heat = 30 * (1 - step / 500000) ** 2 + 0.01, i = Math.floor(random() * n), next = boxes[i][Math.floor(random() * boxes[i].length)];
      if (random() < Math.exp((share(pick[i]) - share(next)) / heat)) { pick[i] = next; if (step % 50 === 0 || heat < 1) { const now = total(); if (now < least - 1e-9) { least = now; best = [...pick]; } } }
    }
  }
  console.log("  names: cost", least.toFixed(1), "worst", best.map((c) => [c.cost, STATIONS[c.i].id]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([c, id]) => `${id} ${c.toFixed(1)}`).join(", "));
  return best.map((c) => [c.ox, c.oy]);
}

/** Free places in the paper for the cut patterns, the largest first: x, y, radius. */
function free({ w, h, P }, land, bends, names) {
  const dots = [...P.map(([x, y]) => [x, y, 13]), ...LINES.flatMap(([a, b], k) => curve(P[idx[a]], P[idx[b]], bends[k], 40).map(([x, y]) => [x, y, 5.5])), ...land.flatMap((ring) => cut(ring, 4, 0).map(([x, y]) => [x, y, 9.5]))];
  const boxes = P.map(([x, y], i) => { const width = NAME_WIDTHS[STATIONS[i].id] * FONT, [ox, oy] = names[i]; return [x + ox - width / 2 - 2.5, y + oy - LABEL_H / 2 - 1, x + ox + width / 2 + 2.5, y + oy + LABEL_H / 2 + 1]; });
  const inside = (x, y) => land.some((ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd; } return odd; });
  const spots = [];
  for (let y = 4; y < h; y += 2.5) for (let x = 4; x < w; x += 2.5) {
    if (!inside(x, y)) continue;
    let r = 60;
    for (const [px, py, pr] of dots) r = Math.min(r, Math.hypot(px - x, py - y) - pr);
    for (const [x0, y0, x1, y1] of boxes) r = Math.min(r, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)));
    if (r > 4) spots.push([x, y, r]);
  }
  const found = [];
  for (;;) {
    let best = null;
    for (const s of spots) if (!best || s[2] > best[2]) best = s;
    if (!best || best[2] < 5 || found.length > 60) return found;
    const place = [best[0], best[1], Math.min(best[2], 26)];
    found.push(place);
    for (const s of spots) s[2] = Math.min(s[2], Math.hypot(s[0] - place[0], s[1] - place[1]) - place[2] - 2);
  }
}

const round = (v) => Math.round(v * 10) / 10;
const flat = (ring) => ring.flatMap(([x, y]) => [round(x), round(y)]);
const bends = LINES.map(bendOf);
const output = {};
for (const [name, options] of Object.entries(LAYOUTS)) {
  const map = build(options), { w, h, P } = map;
  let closest = [Infinity];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (d < closest[0]) closest = [d, STATIONS[i].id, STATIONS[j].id]; }
  const turned = PAIRS.map(([i, j]) => { const t = direction(i, j), dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1]; return [(Math.acos(Math.min(1, (t[0] * dx + t[1] * dy) / Math.hypot(dx, dy))) * 180) / Math.PI, STATIONS[i].id, STATIONS[j].id]; }).sort((a, b) => b[0] - a[0]);
  const close = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (d < 44) close.push(d); }
  console.log(`  ${close.length} pairs under 44 px`);
  console.log(`${name}: closest ${closest[0].toFixed(1)} px (${closest[1]}, ${closest[2]}); turned most: ${turned.slice(0, 6).map((t) => `${t[1]}-${t[2]} ${t[0].toFixed(0)}°`).join(", ")}; middle ${turned[Math.floor(turned.length / 2)][0].toFixed(0)}°`);
  const names = labels(map, bends);
  const inView = (ring) => { const [x0, y0, x1, y1] = bbox(ring); return x1 > -FRAME && y1 > -FRAME && x0 < w + FRAME && y0 < h + FRAME; };
  // What lies far outside the picture is not needed: clamp it to a frame around it.
  const clamp = (ring) => ring.map(([x, y]) => [Math.max(-FRAME, Math.min(w + FRAME, x)), Math.max(-FRAME, Math.min(h + FRAME, y))]).filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
  const land = await paper(map);
  output[name] = {
    width: w, height: h,
    land: land.map((ring) => flat(thin(ring, 0.3))),
    near: map.near.filter((q) => inView(q.ring)).map((q) => thin(clamp(cut(q.ring, 2, 6)), 2.2)).filter((ring) => ring.length > 4 && areaOf(ring) > 40).map((points) => points.flat().map(Math.round)),
    stations: Object.fromEntries(STATIONS.map((s, i) => [s.id, P[i].map(round)])),
    names: Object.fromEntries(STATIONS.map((s, i) => [s.id, names[i].map(round)])),
    motifs: free(map, land, bends, names).map((place) => place.map(round)),
  };
  console.log("  motifs", output[name].motifs.length, "largest", output[name].motifs.slice(0, 5).map((m) => m[2]).join(" "));
}

const text = `/* Written by tools/build-map.mjs. Do not edit by hand. Map: Natural Earth. */
import type { StationId } from "./network";

export interface MapLayout {
  width: number; height: number;
  /** China as rings of x, y, x, y ... */
  land: readonly (readonly number[])[];
  /** The countries around it. */
  near: readonly (readonly number[])[];
  stations: Readonly<Record<StationId, readonly [number, number]>>;
  /** Middle of each name, seen from its station. */
  names: Readonly<Record<StationId, readonly [number, number]>>;
  /** Free places for cut patterns, the largest first: x, y, radius. */
  motifs: readonly (readonly [number, number, number])[];
}

/** How far each line of LINES leaves the straight way, as a share of its length. */
export const BENDS: readonly number[] = ${JSON.stringify(bends.map((b) => Math.round(b * 1000) / 1000))};

export const TALL: MapLayout = ${JSON.stringify(output.tall)};

export const WIDE: MapLayout = ${JSON.stringify(output.wide)};
`;
writeFileSync(fileURLToPath(new URL("../map-data.ts", import.meta.url)), text);
console.log("map-data.ts", (text.length / 1024).toFixed(1), "KB");

const at = process.argv.indexOf("--preview");
if (at > 0) {
  const sharp = require("sharp"), folder = process.argv[at + 1];
  const d = (ring) => `M${Array.from({ length: ring.length / 2 }, (_, i) => `${ring[2 * i]},${ring[2 * i + 1]}`).join("L")}Z`;
  for (const [name, map] of Object.entries(output)) {
    const P = STATIONS.map((s) => map.stations[s.id]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${map.width * 3}" height="${map.height * 3}" viewBox="0 0 ${map.width} ${map.height}"><rect width="100%" height="100%" fill="#4a1614"/>
<path d="${map.near.map(d).join("")}" fill="#5f211c" stroke="#4a1614" stroke-width=".8"/><path d="${map.land.map(d).join("")}" fill="#f1e2c4" stroke="#a63a2c" stroke-width="4" paint-order="stroke"/>${map.motifs.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#a63a2c" opacity=".3"/>`).join("")}
${LINES.map(([a, b], k) => { const c = curve(P[idx[a]], P[idx[b]], bends[k]), len = c.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - c[i - 1][0], p[1] - c[i - 1][1]) : 0), 0), dash = (len - 16) / LINES[k][2]; const dd = `M${c.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L")}`; return `<path d="${dd}" stroke="#7c2019" stroke-width="5" fill="none"/><path d="${dd}" stroke="#e9b949" stroke-width="2" fill="none" stroke-dasharray="${(dash * 0.68).toFixed(2)} ${(dash * 0.32).toFixed(2)}" stroke-dashoffset="${(-8 - dash * 0.16).toFixed(2)}"/>`; }).join("")}
${STATIONS.map((s, i) => { const [x, y] = P[i], [ox, oy] = map.names[s.id], width = NAME_WIDTHS[s.id] * FONT; return `<circle cx="${x}" cy="${y}" r="6.5" fill="#e9b949" stroke="#4a1614" stroke-width="1.5"/><text x="${x + ox}" y="${y + oy + 4.4}" font-size="${FONT}" text-anchor="middle" textLength="${width}" lengthAdjust="spacingAndGlyphs" font-family="sans-serif" font-weight="600" fill="#2a0f0c" stroke="#f1e2c4" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${s.name.en}</text>`; }).join("")}</svg>`;
    await sharp(Buffer.from(svg)).png().toFile(`${folder}/map-${name}.png`);
  }
}

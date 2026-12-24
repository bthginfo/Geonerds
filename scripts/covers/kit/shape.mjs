/**
 * Flat shapes. A shape is a list of polygons { outer, holes } in scene units,
 * y pointing up. The frame of a cover is 16 x 10 units.
 */

const TAU = Math.PI * 2;

export const signedArea = (ring) => {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  return sum / 2;
};

export const inside = ([x, y], ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

/** Drops repeated points, which triangulation does not like. */
export const tidy = (ring, gap = 1e-4) => {
  const out = [];
  for (const point of ring) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > gap) out.push(point);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= gap) out.pop();
  return out;
};

/** Sorts loose rings into outlines and the holes that belong to them. */
export function group(rings, minArea = 0) {
  const sorted = rings.map((ring) => tidy(ring)).filter((ring) => ring.length > 2 && Math.abs(signedArea(ring)) > minArea)
    .map((ring) => ({ ring, area: Math.abs(signedArea(ring)) })).sort((a, b) => b.area - a.area);
  const polygons = [];
  for (const { ring } of sorted) {
    const parents = polygons.filter((polygon) => inside(ring[0], polygon.outer));
    const parent = parents[parents.length - 1];
    const inHole = parent?.holes.some((hole) => inside(ring[0], hole));
    if (parent && !inHole) parent.holes.push(ring); else polygons.push({ outer: ring, holes: [] });
  }
  return polygons;
}

export const mapPoints = (polygons, fn) => polygons.map(({ outer, holes }) => ({ outer: outer.map(fn), holes: holes.map((hole) => hole.map(fn)) }));

export const move = (polygons, dx, dy) => mapPoints(polygons, ([x, y]) => [x + dx, y + dy]);
export const scale = (polygons, sx, sy = sx) => mapPoints(polygons, ([x, y]) => [x * sx, y * sy]);
export const turn = (polygons, degrees) => {
  const c = Math.cos((degrees * Math.PI) / 180), s = Math.sin((degrees * Math.PI) / 180);
  return mapPoints(polygons, ([x, y]) => [x * c - y * s, x * s + y * c]);
};

export function bounds(polygons) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { outer } of polygons) for (const [x, y] of outer) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

/** Moves the shape so that the middle of its box lies on a point, and fits it into a box if one is given. */
export function centre(polygons, at = [0, 0], fit) {
  const [x0, y0, x1, y1] = bounds(polygons);
  const factor = fit ? Math.min(fit[0] / (x1 - x0), fit[1] / (y1 - y0)) : 1;
  return mapPoints(polygons, ([x, y]) => [at[0] + (x - (x0 + x1) / 2) * factor, at[1] + (y - (y0 + y1) / 2) * factor]);
}

export const largest = (polygons, count = 1) => [...polygons].sort((a, b) => Math.abs(signedArea(b.outer)) - Math.abs(signedArea(a.outer))).slice(0, count);

export const ellipse = (rx, ry = rx, at = [0, 0], steps = 96) => [{ outer: Array.from({ length: steps }, (_, i) => [at[0] + rx * Math.cos((i / steps) * TAU), at[1] + ry * Math.sin((i / steps) * TAU)]), holes: [] }];

export const annulus = (outer, inner, at = [0, 0], steps = 128) => [{ outer: ellipse(outer, outer, at, steps)[0].outer, holes: [ellipse(inner, inner, at, steps)[0].outer] }];

/** Part of a ring between two angles in degrees, counted clockwise from the top. */
export function sector(outer, inner, from, to, at = [0, 0]) {
  const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 2.5));
  const point = (radius, degrees) => { const angle = ((90 - degrees) * Math.PI) / 180; return [at[0] + radius * Math.cos(angle), at[1] + radius * Math.sin(angle)]; };
  const ring = Array.from({ length: steps + 1 }, (_, i) => point(outer, from + ((to - from) * i) / steps));
  if (inner > 0) for (let i = steps; i >= 0; i--) ring.push(point(inner, from + ((to - from) * i) / steps)); else ring.push([at[0], at[1]]);
  return [{ outer: ring, holes: [] }];
}

export function rounded(width, height, radius, at = [0, 0], steps = 8) {
  const r = Math.min(radius, width / 2, height / 2), ring = [];
  for (const [cx, cy, start] of [[width / 2 - r, height / 2 - r, 0], [-width / 2 + r, height / 2 - r, 90], [-width / 2 + r, -height / 2 + r, 180], [width / 2 - r, -height / 2 + r, 270]]) {
    for (let i = 0; i <= steps; i++) {
      const angle = ((start + (90 * i) / steps) * Math.PI) / 180;
      ring.push([at[0] + cx + r * Math.cos(angle), at[1] + cy + r * Math.sin(angle)]);
    }
  }
  return [{ outer: tidy(ring), holes: [] }];
}

export const star = (points, outer, inner, at = [0, 0], from = 90) => [{
  outer: Array.from({ length: points * 2 }, (_, i) => { const radius = i % 2 ? inner : outer, angle = ((from + (i * 180) / points) * Math.PI) / 180; return [at[0] + radius * Math.cos(angle), at[1] + radius * Math.sin(angle)]; }), holes: [],
}];

/** Points along a smooth curve through the given points (Catmull-Rom). */
export function curve(points, steps = 16, closed = false) {
  const n = points.length, out = [];
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push(b.map((_, axis) => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t2 + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t3)));
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

/** Evenly spaced points on a polyline, with the direction at each point. */
export function walk(points, gap, offset = 0) {
  const out = [];
  let rest = offset;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], length = Math.hypot(...b.map((value, axis) => value - a[axis]));
    while (rest <= length) {
      const t = length ? rest / length : 0;
      out.push({ at: a.map((value, axis) => value + (b[axis] - value) * t), angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI });
      rest += gap;
    }
    rest -= length;
  }
  return out;
}

/** A band of even width along a polyline, with round ends. */
export function band(points, width, { caps = true, taper } = {}) {
  const left = [], right = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, half = (width / 2) * (taper ? taper(i / (n - 1)) : 1);
    const nx = (-(b[1] - a[1]) / length) * half, ny = ((b[0] - a[0]) / length) * half;
    left.push([points[i][0] + nx, points[i][1] + ny]); right.push([points[i][0] - nx, points[i][1] - ny]);
  }
  const cap = (centrePoint, from, half) => Array.from({ length: 9 }, (_, i) => { const angle = from - (Math.PI * (i + 1)) / 10; return [centrePoint[0] + half * Math.cos(angle), centrePoint[1] + half * Math.sin(angle)]; });
  const ring = [...left];
  if (caps) { const half = (width / 2) * (taper ? taper(1) : 1); ring.push(...cap(points[n - 1], Math.atan2(left[n - 1][1] - points[n - 1][1], left[n - 1][0] - points[n - 1][0]), half)); }
  ring.push(...right.reverse());
  if (caps) { const half = (width / 2) * (taper ? taper(0) : 1); ring.push(...cap(points[0], Math.atan2(right[n - 1][1] - points[0][1], right[n - 1][0] - points[0][0]), half)); }
  return [{ outer: tidy(ring), holes: [] }];
}

/**
 * Draws on a canvas and reads the outline back as polygons. This makes growing,
 * shrinking, joining and cutting shapes simple and always free of crossings.
 * `draw` gets a context whose units are scene units, y pointing up.
 */
export function trace(box, draw, { res = 60, blur = 0, level = 0.5, smooth = 1, minArea = 0.002, tolerance = 0.25 } = {}) {
  const [x0, y0, x1, y1] = box, width = Math.ceil((x1 - x0) * res) + 4, height = Math.ceil((y1 - y0) * res) + 4;
  let canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.setTransform(res, 0, 0, -res, 2 - x0 * res, 2 + y1 * res);
  ctx.lineJoin = ctx.lineCap = "round";
  draw(ctx);
  if (blur) {
    const soft = new OffscreenCanvas(width, height), other = soft.getContext("2d", { willReadFrequently: true });
    other.filter = `blur(${blur * res}px)`;
    other.drawImage(canvas, 0, 0);
    canvas = soft; ctx = other;
  }
  const data = ctx.getImageData(0, 0, width, height).data, limit = level * 255;
  const value = (x, y) => (x < 1 || y < 1 || x > width - 2 || y > height - 2 ? 0 : data[(y * width + x) * 4 + 3]);
  const next = new Map();
  const key = (x, y, side) => (y * width + x) * 2 + side; // side 0: edge to the right, 1: edge down
  const edges = [];
  for (let y = 0; y < height - 1; y++) for (let x = 0; x < width - 1; x++) {
    const a = value(x, y) > limit, b = value(x + 1, y) > limit, c = value(x + 1, y + 1) > limit, d = value(x, y + 1) > limit;
    const code = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
    if (code === 0 || code === 15) continue;
    const top = key(x, y, 0), right = key(x + 1, y, 1), bottom = key(x, y + 1, 0), left = key(x, y, 1);
    const link = (from, to) => { next.set(from, to); edges.push(from); };
    switch (code) {
      case 1: link(left, bottom); break;
      case 2: link(bottom, right); break;
      case 3: link(left, right); break;
      case 4: link(right, top); break;
      case 5: link(left, top); link(right, bottom); break;
      case 6: link(bottom, top); break;
      case 7: link(left, top); break;
      case 8: link(top, left); break;
      case 9: link(top, bottom); break;
      case 10: link(top, right); link(bottom, left); break;
      case 11: link(top, right); break;
      case 12: link(right, left); break;
      case 13: link(right, bottom); break;
      default: link(bottom, left); break;
    }
  }
  const place = (id) => {
    const side = id % 2, cell = (id - side) / 2, x = cell % width, y = (cell - x) / width;
    const from = value(x, y), to = side ? value(x, y + 1) : value(x + 1, y), t = to === from ? 0.5 : (limit - from) / (to - from);
    return [(x + (side ? 0 : t) + 0.5 - 2) / res + x0, y1 - (y + (side ? t : 0) + 0.5 - 2) / res];
  };
  const seen = new Set(), rings = [];
  for (const start of edges) {
    if (seen.has(start)) continue;
    const ring = [];
    for (let at = start; at !== undefined && !seen.has(at); at = next.get(at)) { seen.add(at); ring.push(place(at)); }
    if (ring.length > 3) rings.push(ring);
  }
  return group(rings.map((ring) => { let line = simplify(ring, tolerance / res); for (let i = 0; i < smooth; i++) line = chaikin(line); return line; }), minArea);
}

const chaikin = (ring) => ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; });

/** Douglas-Peucker for a closed ring. */
export function simplify(ring, tolerance) {
  if (ring.length < 5) return ring;
  const line = [...ring, ring[0]], keep = new Uint8Array(line.length);
  let far = 0, best = 0;
  for (let i = 1; i < ring.length; i++) { const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]); if (d > best) { best = d; far = i; } }
  keep[0] = keep[far] = keep[line.length - 1] = 1;
  const stack = [[0, far], [far, line.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop(), [ax, ay] = line[from], [bx, by] = line[to], dx = bx - ax, dy = by - ay, square = dx * dx + dy * dy || 1e-12;
    let index = 0, worst = tolerance;
    for (let i = from + 1; i < to; i++) {
      const t = Math.max(0, Math.min(1, ((line[i][0] - ax) * dx + (line[i][1] - ay) * dy) / square)), d = Math.hypot(line[i][0] - ax - t * dx, line[i][1] - ay - t * dy);
      if (d > worst) { worst = d; index = i; }
    }
    if (index) { keep[index] = 1; stack.push([from, index], [index, to]); }
  }
  return line.slice(0, -1).filter((_, i) => keep[i]);
}

export function paint(ctx, polygons) {
  ctx.beginPath();
  for (const { outer, holes } of polygons) for (const ring of [outer, ...holes]) { ring.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
}

const around = (polygons, margin) => { const [x0, y0, x1, y1] = bounds(polygons); return [x0 - margin, y0 - margin, x1 + margin, y1 + margin]; };

/** Grows (or with a negative distance shrinks) a shape, corners rounded. */
export function buffer(polygons, distance, options = {}) {
  return trace(options.box ?? around(polygons, Math.max(0, distance) + 0.3 + (options.blur ?? 0) * 2), (ctx) => {
    paint(ctx, polygons);
    ctx.fillStyle = ctx.strokeStyle = "#000";
    ctx.fill("evenodd");
    if (!distance) return;
    ctx.globalCompositeOperation = distance > 0 ? "source-over" : "destination-out";
    ctx.lineWidth = Math.abs(distance) * 2;
    ctx.stroke();
  }, options);
}

/** Joins and cuts: steps like ["add", shape], ["cut", shape], ["keep", shape]. */
export function combine(steps, options = {}) {
  const box = options.box ?? around(steps.filter(([kind]) => kind === "add").flatMap(([, shape]) => shape), 0.2);
  return trace(box, (ctx) => {
    for (const [kind, shape] of steps) { ctx.globalCompositeOperation = { add: "source-over", cut: "destination-out", keep: "destination-in" }[kind]; paint(ctx, shape); ctx.fillStyle = "#000"; ctx.fill("evenodd"); }
  }, options);
}

/** A sheet of paper with the shape cut out of it. Islands inside the cut stay as separate pieces. */
export function sheet(polygons, width = 44, height = 34) {
  const inner = polygons.map(({ outer }) => outer), islands = polygons.flatMap(({ holes }) => holes.map((outer) => ({ outer, holes: [] })));
  return [{ outer: [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]], holes: inner }, ...islands];
}

/** Reads an SVG path of M, L, H, V, Q, C and Z commands, y pointing up as in fonts. */
export function fromPath(d, steps = 7) {
  const rings = [];
  let ring = [], x = 0, y = 0;
  for (const [, command, body] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const n = (body.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command === "M") { if (ring.length) rings.push(ring); ring = []; [x, y] = n; ring.push([x, y]); for (let i = 2; i < n.length; i += 2) { [x, y] = [n[i], n[i + 1]]; ring.push([x, y]); } }
    else if (command === "L") for (let i = 0; i < n.length; i += 2) { [x, y] = [n[i], n[i + 1]]; ring.push([x, y]); }
    else if (command === "H") for (const value of n) { x = value; ring.push([x, y]); }
    else if (command === "V") for (const value of n) { y = value; ring.push([x, y]); }
    else if (command === "Q") for (let i = 0; i < n.length; i += 4) {
      const [cx, cy, ex, ey] = n.slice(i, i + 4);
      for (let s = 1; s <= steps; s++) { const t = s / steps, u = 1 - t; ring.push([u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]); }
      [x, y] = [ex, ey];
    } else if (command === "C") for (let i = 0; i < n.length; i += 6) {
      const [ax, ay, bx, by, ex, ey] = n.slice(i, i + 6);
      for (let s = 1; s <= steps; s++) { const t = s / steps, u = 1 - t; ring.push([u ** 3 * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t ** 3 * ex, u ** 3 * y + 3 * u * u * t * ay + 3 * u * t * t * by + t ** 3 * ey]); }
      [x, y] = [ex, ey];
    } else if (command === "Z") { if (ring.length) rings.push(ring); ring = []; }
  }
  if (ring.length) rings.push(ring);
  return rings;
}

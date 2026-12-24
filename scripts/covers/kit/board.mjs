import * as THREE from "three";
import { signedArea, tidy } from "./shape.mjs";

/**
 * A flat shape as a solid with chamfered or rounded edges. The faces are
 * triangulated before the edge is drawn in, so narrow capes and bays can fold
 * over without tearing the face (three's own extrusion does tear there).
 * Material 0 is the face, material 1 the edge.
 */
export function cutOut(polygons, { z = 0, h = 0.2, bevel = 0.03, round = 1, inset = 0, back = true } = {}) {
  const position = [], normal = [], faces = [], sides = [];
  const chamfer = Math.max(0, Math.min(bevel, h / 2.02));
  // Cross-section of the edge from the lower to the upper face: how far in, how high, and the lean of its normal.
  const quarter = Array.from({ length: round + 1 }, (_, i) => (i / round) * (Math.PI / 2));
  const lower = quarter.map((a) => ({ into: inset + chamfer * (1 - Math.sin(a)), up: z + chamfer * (1 - Math.cos(a)), lean: a - Math.PI / 2 }));
  const upper = quarter.map((a) => ({ into: inset + chamfer * (1 - Math.cos(a)), up: z + h - chamfer * (1 - Math.sin(a)), lean: a }));
  const strips = chamfer ? [...pairs(back ? lower : [lower[lower.length - 1]]), [lower[lower.length - 1], upper[0]], ...pairs(upper)] : [[{ into: inset, up: z, lean: 0 }, { into: inset, up: z + h, lean: 0 }]];

  for (const { outer, holes } of polygons) {
    const rings = [outer, ...holes].map((ring, i) => { const line = tidy(ring); return signedArea(line) > 0 === (i === 0) ? line : line.reverse(); }).filter((ring) => ring.length > 2);
    if (!rings.length) continue;
    const edges = rings.map(miter);
    // Faces.
    const triangles = THREE.ShapeUtils.triangulateShape(rings[0].map(vector), rings.slice(1).map((ring) => ring.map(vector)));
    const points = rings.flat(), slants = edges.flatMap(({ slant }) => slant), into = inset + chamfer;
    const cap = (height, up) => {
      const start = position.length / 3;
      points.forEach(([x, y], i) => { position.push(x - slants[i][0] * into, y - slants[i][1] * into, height); normal.push(0, 0, up); });
      for (const [a, b, c] of triangles) { const flip = orientation(points[a], points[b], points[c]) > 0 !== up > 0; faces.push(start + a, start + (flip ? c : b), start + (flip ? b : c)); }
    };
    cap(z + h, 1);
    if (back) cap(z, -1);
    // Edges.
    rings.forEach((ring, r) => {
      const { slant, facing, soft } = edges[r];
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length, from = soft[i] ? soft[i] : facing[i], to = soft[j] ? soft[j] : facing[i];
        for (const [low, high] of strips) {
          const start = position.length / 3;
          for (const [index, side, at] of [[i, from, low], [j, to, low], [j, to, high], [i, from, high]]) {
            position.push(ring[index][0] - slant[index][0] * at.into, ring[index][1] - slant[index][1] * at.into, at.up);
            const lean = round > 1 ? at.lean : (low.lean + high.lean) / 2, c = Math.cos(lean);
            normal.push(side[0] * c, side[1] * c, Math.sin(lean));
          }
          sides.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex([...faces, ...sides].length > 65535 || position.length > 196000 ? new THREE.Uint32BufferAttribute(faces.concat(sides), 1) : new THREE.Uint16BufferAttribute(faces.concat(sides), 1));
  geometry.addGroup(0, faces.length, 0);
  geometry.addGroup(faces.length, sides.length, 1);
  return geometry;
}

const vector = ([x, y]) => new THREE.Vector2(x, y);
const pairs = (list) => list.slice(1).map((item, i) => [list[i], item]);
const orientation = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);

/** For every corner: the way outwards (long enough to keep both edges parallel), and normals for flat or soft shading. */
function miter(ring) {
  const n = ring.length, facing = ring.map(([x, y], i) => { const [nx, ny] = ring[(i + 1) % n], dx = nx - x, dy = ny - y, length = Math.hypot(dx, dy) || 1; return [dy / length, -dx / length]; });
  const slant = [], soft = [];
  for (let i = 0; i < n; i++) {
    const a = facing[(i - 1 + n) % n], b = facing[i], dot = a[0] * b[0] + a[1] * b[1], sum = [a[0] + b[0], a[1] + b[1]];
    const factor = Math.min(1 / Math.max(0.05, 1 + dot), 1.7 / (Math.hypot(...sum) || 1));
    slant.push([sum[0] * factor, sum[1] * factor]);
    const length = Math.hypot(...sum) || 1;
    soft.push(dot > 0.8 ? [sum[0] / length, sum[1] / length] : null);
  }
  return { facing, slant, soft };
}

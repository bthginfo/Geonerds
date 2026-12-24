/** Flags as stations: every line stands for something two countries share. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.9, 0.05));
  const rail = (points, r = 1.3) => points.flatMap((b, i) => {
    if (!i || i === points.length - 1) return [b];
    const [a, c] = [points[i - 1], points[i + 1]], da = Math.hypot(a[0] - b[0], a[1] - b[1]), dc = Math.hypot(c[0] - b[0], c[1] - b[1]), cut = Math.min(r, da / 2.05, dc / 2.05);
    const p = [b[0] + ((a[0] - b[0]) / da) * cut, b[1] + ((a[1] - b[1]) / da) * cut], q = [b[0] + ((c[0] - b[0]) / dc) * cut, b[1] + ((c[1] - b[1]) / dc) * cut];
    return Array.from({ length: 13 }, (_, s) => { const t = s / 12, u = 1 - t; return [u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]; });
  });
  const lines = [
    [[0.72, 0.13, 175], [[-13, -3.5], [-1.9, -3.5], [0.4, -5.8], [13, -5.8]]],
    [[0.7, 0.14, 235], [[-4.7, 10], [-4.7, -1.2], [-3.7, -2.2], [-3.7, -10]]],
    [accent.pink, [[4.7, 10], [4.7, -0.9], [4.1, -1.5], [4.1, -10]]],
    [accent.sun, [[0, 10], [0, -1.05], [2.15, -3.2], [13, -3.2]]],
    [accent.coral, [[-13, 3.5], [-6.6, 3.5], [-2.9, -0.2], [2.4, -0.2], [7, 4.4], [13, 4.4]]],
  ];
  lines.forEach(([face, points], i) => {
    const path = rail(points);
    k.slab(shape.band(path, 1.06), { z: i * 0.17, h: 0.1, bevel: 0.02, face: accent.paper });
    k.slab(shape.band(path, 0.76), { z: i * 0.17 + 0.05, h: 0.12, bevel: 0.03, face });
  });
  const stop = async (code, x, y, r, middle) => {
    const map = await k.flag(code, { px: 1000 }), wide = 2 * r * map.userData.ratio;
    k.slab(shape.ellipse(r + 0.27), { h: 1.02, bevel: 0.1, round: 4, face: accent.paper, at: [x, y, 0] });
    k.slab(shape.ellipse(r + 0.03), { z: 1.02, h: 0.02, bevel: 0, face: tone(0.3, 0.08), at: [x, y, 0] });
    k.slab(shape.ellipse(r), { z: 1.02, h: 0.14, bevel: 0.05, round: 4, map, box: [-middle * wide, -r, (1 - middle) * wide, r], side: accent.paper, at: [x, y, 0] });
  };
  await stop("ar", 0, -0.2, 1.75, 0.5);
  await stop("es", -4.72, 1.6, 1.32, 0.42);
  await stop("uy", 4.72, 2.08, 1.32, 0.34);
  await stop("cl", 4.1, -3.2, 1.32, 0.33);
  await stop("pt", -3.7, -3.5, 1.32, 0.4);
  view.tilt = 30; view.turn = -9; view.at = [0, -0.3, 0.6]; view.zoom = 1.03; look.key.soft = 0.085;
}

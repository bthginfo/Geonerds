/** Sixteen flags, four trays: crosses, moons, suns and discs, birds. The last one is still in the air. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.42, 0.15));
  const board = k.group({ rot: [0, 0, 9] });
  const rows = [
    { colour: accent.sun, flags: ["dk", "fi", "se", "no"] },
    { colour: accent.leaf, flags: ["tr", "pk", "tn", "az"] },
    { colour: accent.sky, flags: ["jp", "bd", "pw", "la"] },
    { colour: [0.72, 0.16, 330], flags: ["pg", "ug", "zm", "dm"] },
  ];
  const w = 2.55, h = 1.7, gapX = 0.36, pitch = 2.42;
  for (const [y, { colour, flags }] of rows.entries()) {
    const cy = (1.5 - y) * pitch;
    k.slab(shape.combine([["add", shape.rounded(12.6, 2.18, 0.42)], ...flags.map((_, x) => ["cut", shape.rounded(w + 0.1, h + 0.1, 0.17, [(x - 1.5) * (w + gapX), 0])])], { res: 70, smooth: 0 }), { z: 0.08, h: 0.34, bevel: 0.05, round: 3, face: colour, parent: board, at: [0, cy, 0] });
    k.slab(shape.rounded(12.5, 2.08, 0.4), { h: 0.1, bevel: 0, face: k.color(colour).clone().multiplyScalar(0.55), parent: board, at: [0, cy, 0] });
    for (const [x, code] of flags.entries()) {
      const loose = y === 2 && x === 2;
      await k.flagCard(code, { ratio: 1.5, height: h, r: 0.14, h: 0.3, px: 640, parent: board, at: [(x - 1.5) * (w + gapX) + (loose ? 0.25 : 0), cy + (loose ? 0.35 : 0), loose ? 2.1 : 0.16], rot: loose ? [9, 10, 7] : [0, 0, 0] });
    }
  }
  view.tilt = 32; view.at = [0.35, -0.15, 0]; view.zoom = 1.06; look.key.soft = 0.09;
}

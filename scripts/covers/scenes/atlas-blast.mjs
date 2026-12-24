/** Country-shaped blocks on a board; a full row bursts while the next piece comes down. */
export default async function cover(k) {
  const { view, look, tone, shape, random, accent } = k;
  k.ground(tone(0.44, 0.18));
  const pieces = await k.json("/src/data/atlas-blast-pieces.json"), step = 1.16, size = 9, at = (x, y) => [(x - 4) * step, (4 - y) * step];
  k.slab(shape.rounded(size * step + 0.7, size * step + 0.7, 0.5), { h: 0.34, bevel: 0.07, round: 3, face: tone(0.27, 0.12) });
  const cell = shape.rounded(step - 0.1, step - 0.1, 0.16), cube = shape.rounded(step - 0.09, step - 0.09, 0.2);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) k.slab(cell, { z: 0.34, h: 0.03, bevel: 0, face: tone(0.3 + ((x + y) % 2) * 0.018, 0.11), at: [...at(x, y), 0], cast: false });
  const colours = { a: accent.sun, b: [0.8, 0.13, 215], c: [0.78, 0.16, 150], d: accent.coral, e: [0.95, 0.02, 320], f: [0.72, 0.17, 295] };
  const board = ["f.....cc.", "ff...ccc.", ".f....c..", "dd..e...a", "bbcccddaa", "ddd.ee.ba", ".dd.eeebb", "aa...fbbb", "aaa.fff.."];
  const block = (x, y, z, colour, extra = {}) => k.slab(cube, { h: 0.86, bevel: 0.13, round: 5, face: colour, at: [x, y, z], ...extra });
  board.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === "." || y === 4) return;
    block(...at(x, y), 0.36, colours[letter]);
  }));
  // The full row lights up and flies apart from the middle.
  [...board[4]].forEach((letter, x) => {
    const [cx, cy] = at(x, 4), away = (x - 4) / 4, rise = 0.75 + (1 - Math.abs(away)) * 1.7 + random.range(0, 0.4);
    block(cx + away * 0.55, cy + random.range(-0.15, 0.2), rise, k.paper(colours[letter], { emissive: k.color(colours[letter]), emissiveIntensity: 0.35 }), { rot: [random.range(-28, 28), random.range(-24, 24) + away * 26, random.range(-22, 22)], size: 0.93 });
    k.slab(cell, { z: 0.37, h: 0.02, bevel: 0, face: k.lamp([0.93, 0.11, 95], 1.05), at: [cx, cy, 0], cast: false });
    k.glow([cx, cy, 0.6], 2.6, [0.88, 0.13, 85], 0.24, { front: true });
    for (let n = 0; n < 5; n++) k.slab(shape.rounded(0.16, 0.16, 0.03), { h: 0.16, bevel: 0.02, face: k.paper(colours[letter], { emissive: k.color(colours[letter]), emissiveIntensity: 0.45 }), at: [cx + random.range(-0.8, 0.8), cy + random.range(-1.2, 1.3), random.range(0.9, 3.4)], rot: [random.range(0, 90), random.range(0, 90), 0], size: random.range(0.5, 1.4), cast: false });
  });
  // The next piece: Poland, with its real border drawn on top.
  const { cells, outline, w, h } = pieces.POL, poland = k.group({ at: [2.05, 1.35, 4.1], rot: [9, -7, -13], size: 1.12 });
  for (const [cy, cx] of cells) block((cx - (w - 1) / 2) * step, ((h - 1) / 2 - cy) * step, 0, colours.b, { parent: poland });
  const rings = shape.fromPath(outline.replace(/([MLZ])/g, "$1 ")).map((ring) => ring.map(([x, y]) => [(x / 10 - w / 2) * step, (h / 2 - y / 10) * step]));
  const line = shape.group(rings, 0.02);
  k.slab(shape.combine([["add", shape.buffer(line, 0.05, { res: 90 })], ["cut", shape.buffer(line, -0.03, { res: 90 })]], { res: 90 }), { z: 0.87, h: 0.03, bevel: 0.006, face: [0.98, 0.01, 220], parent: poland });
  view.tilt = 36; view.turn = 16; view.at = [0.3, 0.5, 1]; view.zoom = 1; look.key.soft = 0.09;
}

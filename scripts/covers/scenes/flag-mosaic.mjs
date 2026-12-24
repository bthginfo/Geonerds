/** Tiles turn over one after the other and let the flag of Canada come through. */
export default async function cover(k) {
  const { view, look, tone, shape, random } = k;
  k.ground(tone(0.24, 0.1));
  const size = 1.36, gap = 0.1, columns = 14, rows = 9, board = k.group({ rot: [0, 0, -8] });
  const flag = await k.flag("ca", { px: 2400 }), high = rows * size * 0.96, wide = high * 2, back = [tone(0.6, 0.17), tone(0.56, 0.18), tone(0.64, 0.155)];
  const outline = shape.rounded(size - gap, size - gap, 0.13), half = (size - gap) / 2;
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const cx = (x - (columns - 1) / 2) * size, cy = ((rows - 1) / 2 - y) * size;
    // Open on the left, closed on the right, with a restless border in between.
    const front = ((cx - 1.5) * 0.8 - cy * 0.62) / 3.1 + random.range(-0.62, 0.62), turned = Math.min(1, Math.max(0, 0.5 - front * 0.75));
    const angle = turned > 0.86 ? 0 : turned < 0.2 ? 180 : 180 * (1 - (turned - 0.2) / 0.66);
    const tile = k.group({ parent: board, at: [cx, cy, 0.12 + Math.sin((angle * Math.PI) / 180) * half * 0.95 + random.range(0, 0.05)], rot: [0, -angle, 0] });
    const u = cx / wide, v = cy / high;
    k.slab(outline, { h: 0.1, bevel: 0.03, map: flag, box: [-wide / 2 - u * wide, -high / 2 - v * high, wide / 2 - u * wide, high / 2 - v * high], side: k.accent.paper, parent: tile });
    const cover = k.slab(outline, { h: 0.12, bevel: 0.035, face: random.pick(back), parent: tile });
    cover.rotation.y = Math.PI;
    if ((x + y) % 2 === 0) { const mark = k.slab(shape.star(4, 0.3, 0.1), { h: 0.03, bevel: 0.01, face: tone(0.7, 0.14), parent: tile, at: [0, 0, -0.12] }); mark.rotation.y = Math.PI; }
  }
  view.tilt = 27; view.turn = 6; view.at = [0.2, 0.1, 0];
  look.key.soft = 0.09;
}

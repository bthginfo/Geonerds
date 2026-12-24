/** Letter blocks on a map of mountains: a guess, and below it the right word. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  k.ground(tone(0.5, 0.13));
  // Contour lines of invented hills, cut from paper and stacked.
  const hills = [[-6.5, 4.6, 3.4], [-1.2, 5.6, 2.9], [5.8, 4.4, 3.6], [8.6, -1.6, 2.8], [-8.6, -2.2, 3.1], [2.4, -6.2, 3.2], [-4.2, -6.4, 2.6]];
  for (let level = 0; level < 5; level++) {
    const layer = shape.trace([-15, -11, 15, 11], (ctx) => {
      ctx.globalCompositeOperation = "lighter";
      for (const [x, y, r] of hills) for (let n = 0; n < 5; n++) { const g = ctx.createRadialGradient(x + n * 0.7 - 1.4, y + Math.sin(n * 2 + x) * 1.1, 0, x + n * 0.7 - 1.4, y + Math.sin(n * 2 + x) * 1.1, r * (0.8 + 0.12 * n)); g.addColorStop(0, "rgba(0,0,0,.34)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(-15, -11, 30, 22); }
    }, { res: 26, level: 0.16 + level * 0.13, smooth: 2 });
    k.slab(layer, { z: level * 0.13, h: 0.13, bevel: 0.02, face: tone(0.55 + level * 0.055, 0.125 - level * 0.012) });
  }
  const colours = { hit: [0.68, 0.17, 150], near: [0.83, 0.165, 85], miss: [0.72, 0.022, 255] };
  const block = (letter, state, x, y, lift = 0, lean = 0) => {
    const holder = k.group({ at: [x, y, 0.62 + lift], rot: [lean, 0, 0] });
    k.slab(shape.rounded(2.5, 2.5, 0.36), { h: 0.85, bevel: 0.13, round: 5, face: colours[state], parent: holder, z: -0.4 });
    k.slab(k.letters(letter, { size: 1.42 }), { h: 0.09, bevel: 0.02, face: [0.99, 0.004, 90], z: 0.42, parent: holder });
  };
  [..."JAPAN"].forEach((letter, i) => block(letter, ["miss", "miss", "hit", "hit", "near"][i], (i - 2) * 2.72, 1.5));
  [..."NEPAL"].forEach((letter, i) => block(letter, "hit", (i - 2) * 2.72, -1.42, i === 4 ? 0.75 : 0, i === 4 ? 24 : 0));
  view.tilt = 33; view.turn = -7; view.at = [0, 0.05, 0.5]; view.zoom = 1.02; look.key.soft = 0.09;
}

/** A rocket bursts over the harbour and leaves the flag of Sweden in the sky. */
export default async function cover(k) {
  const { view, look, tone, shape, random } = k;
  k.scene.background = k.color(tone(0.17, 0.085, 300));
  k.beams((ctx) => { for (const [x, y, r, colour, a] of [[0.2, 1.2, 9.5, tone(0.42, 0.16, 285), 0.62], [0, -4.6, 8.5, tone(0.6, 0.18, 335), 0.62]]) { const sky = ctx.createRadialGradient(x, y, 0.4, x, y, r); sky.addColorStop(0, k.css(colour, a)); sky.addColorStop(1, k.css(colour, 0)); ctx.fillStyle = sky; ctx.fillRect(-13, -9, 26, 18); } }, { y: 0, area: [26, 18] }).rotation.set(0, 0, 0);
  for (let i = 0; i < 70; i++) k.glow([random.range(-8.2, 8.2), random.range(-2, 5), 0.1], random.range(0.07, 0.17), [0.96, 0.03, 250], random.range(0.25, 0.8), { sharp: 1.5 });
  // The flag as sparks: 17 by 11 points, each with a trail from the middle.
  const columns = 17, rows = 11, gap = 0.585, centre = [0.1, 1.15], flag = document.createElement("canvas"); flag.width = columns; flag.height = rows;
  const pen = flag.getContext("2d", { willReadFrequently: true }), big = document.createElement("canvas"); big.width = columns * 16; big.height = rows * 16; big.getContext("2d").drawImage(await k.image("/public/flags-true/se.svg"), 0, 0, big.width, big.height); pen.imageSmoothingQuality = "high"; pen.drawImage(big, 0, 0, columns, rows);
  const pixels = pen.getImageData(0, 0, columns, rows).data, dots = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) { const yellow = pixels[(y * columns + x) * 4] > 110; dots.push([centre[0] + (x - (columns - 1) / 2) * gap + random.range(-0.05, 0.05), centre[1] + ((rows - 1) / 2 - y) * gap + random.range(-0.05, 0.05), yellow]); }
  k.beams((ctx) => {
    for (const [x, y, yellow] of dots) { const colour = yellow ? [0.82, 0.17, 80] : [0.62, 0.17, 250], from = [centre[0] + (x - centre[0]) * 0.76, centre[1] + (y - centre[1]) * 0.76 + 0.05], trail = ctx.createLinearGradient(...from, x, y); trail.addColorStop(0, k.css(colour, 0)); trail.addColorStop(1, k.css(colour, 0.75)); ctx.strokeStyle = trail; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(x, y); ctx.stroke(); }
  }, { y: 0, area: [18, 12], res: 110 }).rotation.set(0, 0, 0);
  for (const [x, y, yellow] of dots) { const size = random.range(0.9, 1.12), colour = yellow ? [0.82, 0.17, 80] : [0.6, 0.2, 256]; k.glow([x, y, 0.4], 0.92 * size, colour, 1.0, { sharp: 1.5 }); k.glow([x, y, 0.45], 0.36 * size, yellow ? [0.93, 0.18, 98] : [0.78, 0.13, 240], 1.0, { sharp: 0.9 }); }
  k.glow([...centre, 0.2], 13, tone(0.62, 0.16, 270), 0.1, { sharp: 1.5 });
  // Two smaller bursts and the rocket's own trail.
  const burst = (x, y, size, colour, rays) => { for (let i = 0; i < rays; i++) { const a = (i / rays) * Math.PI * 2, far = size * random.range(0.82, 1.06); for (let s = 0.3; s <= 1; s += 0.1) k.glow([x + Math.cos(a) * far * s, y + Math.sin(a) * far * s - s * s * 0.1 * size, 0.2], 0.09 + s * 0.13, colour, 0.2 + s * 0.75, { sharp: 1.4 }); } k.glow([x, y, 0.2], size * 2.6, colour, 0.28, { sharp: 1.6 }); };
  burst(-6.5, 3.0, 1.35, [0.78, 0.17, 345], 18); burst(6.75, 3.3, 1.2, [0.85, 0.14, 75], 16); burst(6.4, -0.6, 0.85, [0.82, 0.13, 175], 14);
  for (let i = 0; i < 60; i++) { const t = i / 59; k.glow([1.4 - t * 1.25 + Math.sin(t * 5) * 0.12, -4.4 + t * 3.0, 0.3], 0.1 + t * 0.16, [0.88, 0.13, 80], 0.15 + t * 0.6, { sharp: 1.6 }); }
  // The old town as layers of dark paper, a few windows lit.
  const roofs = (seed, base, low, high, colour, z, light) => {
    const dice = k.dice(seed), steps = [], windows = [];
    for (let x = -9.5; x < 9.5;) {
      const w = dice.range(0.7, 1.25), h = base + dice.range(low, high), kind = dice();
      steps.push(["add", [{ outer: [[x, -9], [x + w, -9], [x + w, h], [x, h]], holes: [] }]]);
      if (kind < 0.62) steps.push(["add", [{ outer: [[x - 0.02, h - 0.01], [x + w + 0.02, h - 0.01], [x + w / 2, h + w * 0.55]], holes: [] }]]); else if (kind < 0.74) steps.push(["add", [{ outer: [[x + w * 0.2, h - 0.1], [x + w * 0.8, h - 0.1], [x + w * 0.8, h + 1.0], [x + w * 0.5, h + 2.5], [x + w * 0.2, h + 1.0]], holes: [] }]]);
      for (let wy = h - 0.34; wy > -5.4; wy -= 0.42) for (const wx of [x + w * 0.28, x + w * 0.72]) if (dice() < light) windows.push([wx, wy]);
      x += w * 0.98;
    }
    k.slab(shape.combine(steps, { box: [-9.6, -7, 9.6, 5], res: 60, smooth: 0 }), { z, h: 0.18, bevel: 0.03, face: colour });
    for (const [wx, wy] of windows) { k.slab(shape.rounded(0.13, 0.19, 0.02), { z: z + 0.18, h: 0.01, bevel: 0, face: k.lamp([0.86, 0.14, 78], 1), at: [wx, wy, 0], cast: false }); }
  };
  roofs("behind", -4.0, 0, 0.75, tone(0.31, 0.11, 305), 0.6, 0.16);
  roofs("in front", -4.75, 0, 0.6, tone(0.2, 0.08, 300), 1.1, 0.3);
  look.key.power = 0.5; look.sky.power = 0.4; look.key.tint = tone(0.85, 0.1, 280); look.vignette = 0.2;
  view.at = [0, 0, 0.4];
}

/** A scratch card: silver foil, half of it rubbed away with a coin, the flag of Kenya below. */
export default async function cover(k) {
  const { view, look, tone, shape, random, accent } = k;
  k.ground(tone(0.79, 0.165, 72));
  const card = k.group({ rot: [0, 0, -9] });
  const w = 13.6, h = 8.6;
  k.slab(shape.rounded(w + 0.7, h + 0.7, 0.6), { h: 0.22, face: accent.paper, parent: card });
  await k.flagCard("ke", { w, ratio: w / h, r: 0.32, h: 0.05, at: [0, 0, 0.21], px: 2400, parent: card });
  // The path of the coin: a zigzag with ragged edges.
  const zig = [[-6.7, 3.7], [-2.2, 3.95], [-6.6, 2.5], [0.4, 3.35], [-6.5, 1.1], [1.7, 2.5], [-6.1, -0.35], [2.5, 1.45], [-5.5, -1.7], [2.9, 0.35], [-4.3, -2.85], [2.7, -0.75], [-2.5, -3.5], [2.1, -1.95]];
  const rub = (ctx, margin) => {
    for (let i = 1; i < zig.length; i++) {
      const [ax, ay] = zig[i - 1], [bx, by] = zig[i];
      for (let n = 0; n < 9; n++) {
        const side = (n - 4) * 0.17, from = random.range(-0.05, 0.1), to = random.range(0.9, 1.05), nx = -(by - ay), ny = bx - ax, l = Math.hypot(nx, ny);
        ctx.lineWidth = random.range(0.12, 0.3) + margin;
        ctx.beginPath(); ctx.moveTo(ax + (bx - ax) * from + (nx / l) * side, ay + (by - ay) * from + (ny / l) * side);
        ctx.lineTo(ax + (bx - ax) * to + (nx / l) * side, ay + (by - ay) * to + (ny / l) * side); ctx.stroke();
      }
    }
  };
  const foil = shape.trace([-w / 2 - 0.1, -h / 2 - 0.1, w / 2 + 0.1, h / 2 + 0.1], (ctx) => {
    shape.paint(ctx, shape.rounded(w, h, 0.32)); ctx.fill();
    ctx.globalCompositeOperation = "destination-out"; rub(ctx, 0);
  }, { res: 80, smooth: 0, tolerance: 0.35, minArea: 0.004 });
  const print = k.texture(2720, 1720, (ctx, tw, th) => {
    const sheen = ctx.createLinearGradient(0, 0, tw, th); for (const [at, shade] of [[0, "#8b94a4"], [0.28, "#a9b1be"], [0.5, "#7f8898"], [0.74, "#b3bac6"], [1, "#868fa0"]]) sheen.addColorStop(at, shade); ctx.fillStyle = sheen; ctx.fillRect(0, 0, tw, th);
    for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(${random() < 0.5 ? "255,255,255" : "40,50,70"},${random.range(0.02, 0.07)})`; ctx.fillRect(0, random() * th, tw, random.range(1, 4)); }
    for (let y = 0; y < 11; y++) for (let x = 0; x < 17; x++) {
      ctx.save(); ctx.translate((x + (y % 2) / 2) * 170, y * 172 + 20); ctx.strokeStyle = "#6c7587"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, 7); ctx.moveTo(0, -44); ctx.lineTo(0, 44); ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 44, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
  });
  k.room.strength = 1.05;
  const metal = k.shiny([1, 0, 0], { metal: 0.6, rough: 0.42, reflect: 0.62, map: print });
  k.slab(foil, { h: 0.09, bevel: 0.015, at: [0, 0, 0.27], map: metal, box: [-w / 2, -h / 2, w / 2, h / 2], side: [0.86, 0.006, 250], parent: card });
  // Crumbs of foil where the coin has been.
  for (let i = 0; i < 90; i++) {
    const leg = Math.floor(random() * (zig.length - 1)), t = random(), spread = random.range(-1.25, 1.25);
    const x = zig[leg][0] + (zig[leg + 1][0] - zig[leg][0]) * t + spread, y = zig[leg][1] + (zig[leg + 1][1] - zig[leg][1]) * t + random.range(-0.9, 0.9), size = random.range(0.03, 0.11) * (random() < 0.12 ? 1.9 : 1);
    if (Math.abs(x) > w / 2 - 0.2 || Math.abs(y) > h / 2 - 0.2) continue;
    k.slab([{ outer: Array.from({ length: 6 }, (_, n) => [Math.cos(n * 1.05) * size * random.range(0.5, 1.4), Math.sin(n * 1.05) * size * random.range(0.3, 1)]), holes: [] }], { h: 0.03, bevel: 0, at: [x, y, 0.3 + random.range(0, 0.1)], rot: [random.range(-35, 35), random.range(-35, 35), random.range(0, 180)], face: k.paper([0.72, 0.012, 255]), parent: card });
  }
  // The coin, tipped on its edge.
  const coin = k.group({ at: [3.75, -1.55, 1.55], rot: [36, 32, -14], size: 1.14 }), gold = k.shiny([0.92, 0.15, 92], { metal: 0.7, rough: 0.24, reflect: 1.1, coat: 0.5, emissive: k.color([0.78, 0.165, 74]), emissiveIntensity: 0.3 });
  k.slab(shape.ellipse(1.75, 1.75, [0, 0], 120), { h: 0.3, bevel: 0.05, round: 4, face: k.shiny([0.88, 0.16, 88], { metal: 0.6, rough: 0.34, emissive: k.color([0.76, 0.165, 72]), emissiveIntensity: 0.28 }), z: -0.15, parent: coin });
  k.slab(shape.annulus(1.75, 1.5), { h: 0.1, bevel: 0.04, round: 4, face: gold, z: 0.12, parent: coin });
  const lines = [...shape.annulus(1.12, 1.01), ...shape.band([[-1.05, 0], [1.05, 0]], 0.1), ...shape.band([[0, -1.05], [0, 1.05]], 0.1), ...[[0.5], [-0.5]].flatMap(([side]) => shape.band(Array.from({ length: 21 }, (_, i) => [side * Math.cos(((i - 10) / 10) * 1.45), 1.03 * Math.sin(((i - 10) / 10) * 1.45)]), 0.1))];
  k.slab(shape.combine(lines.map((line) => ["add", [line]]), { res: 90 }), { h: 0.08, bevel: 0.025, round: 2, face: gold, z: 0.12, parent: coin });
  view.tilt = 16; look.key.soft = 0.09;
}

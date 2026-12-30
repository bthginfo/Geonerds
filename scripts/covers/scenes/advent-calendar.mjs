/** An old town in the snow. One window is open already, and in it hangs the Earth like a bauble. */
export default async function cover(k) {
  const { view, look, tone, shape, random } = k;
  const snow = [0.985, 0.008, 240], cream = [0.965, 0.03, 85], teal = tone(0.52, 0.09, 192), gold = k.shiny([0.88, 0.135, 86], { metal: 0.8, rough: 0.26 });
  k.scene.background = k.color(tone(0.24, 0.085, 274));
  k.beams((ctx) => { const sky = ctx.createRadialGradient(-6, 4, 0.5, -6, 4, 12); sky.addColorStop(0, k.css(tone(0.48, 0.12, 274), 0.85)); sky.addColorStop(1, k.css(tone(0.24, 0.085, 274), 0)); ctx.fillStyle = sky; ctx.fillRect(-14, -9, 28, 18); }, { y: 0, at: [0, 0], area: [28, 18] }).rotation.set(0, 0, 0);
  for (let i = 0; i < 70; i++) k.glow([random.range(-9, 9), random.range(0, 6), -4], random.range(0.08, 0.24), [0.97, 0.03, 220], random.range(0.35, 1), { sharp: 1.5 });
  k.slab(shape.ellipse(0.95, 0.95, [-6.65, 3.75]), { z: -3.4, h: 0.1, bevel: 0.03, face: k.lamp([0.97, 0.06, 92], 1.05) }); k.glow([-6.65, 3.75, -3.5], 6, [0.85, 0.08, 95], 0.26);

  const stroke = (points, wide, z, h, face = snow) => k.slab(shape.buffer(shape.band(points, wide), 0.04, { res: 70 }), { z, h, bevel: 0.1, round: 4, face });
  const plate = (number, x, y, z, size = 1) => { k.slab(shape.rounded(1.22 * size, 1.16 * size, 0.26 * size), { z, h: 0.09, bevel: 0.03, face: cream, at: [x, y, 0] }); k.slab(k.letters(String(number), { size: 0.86 * size }), { z: z + 0.09, h: 0.05, bevel: 0.015, face: [0.27, 0.06, 40], at: [x, y, 0] }); };
  // A closed window: frame, two shutters with slats, a number and snow on the sill.
  const shut = (number, x, y, z, paint, frame = cream, w = 2.1, h = 2.25) => {
    k.slab(shape.rounded(w + 0.42, h + 0.42, 0.12), { z, h: 0.09, bevel: 0.03, face: frame, at: [x, y, 0] });
    for (const side of [-1, 1]) {
      k.slab(shape.rounded(w / 2 - 0.05, h, 0.07), { z: z + 0.09, h: 0.13, bevel: 0.035, face: paint, at: [x + (side * w) / 4, y, 0] });
      for (let i = 0; i < 7; i++) k.slab(shape.rounded(w / 2 - 0.4, 0.1, 0.03), { z: z + 0.22, h: 0.02, bevel: 0.008, face: [paint[0] - 0.1, paint[1], paint[2]], at: [x + (side * w) / 4, y + h / 2 - 0.36 - i * 0.255, 0], cast: false });
    }
    plate(number, x, y, z + 0.24);
    stroke([[x - w / 2 - 0.25, y - h / 2 - 0.2], [x, y - h / 2 - 0.15], [x + w / 2 + 0.25, y - h / 2 - 0.2]], 0.3, z + 0.05, 0.34);
  };

  // The neighbours: stepped gable on the left, timber frame on the right.
  const steps = [[-12, -8], [-12, 3.1], [-8.5, 3.1], [-8.5, 2.2], [-7.6, 2.2], [-7.6, 1.3], [-6.7, 1.3], [-6.7, 0.4], [-5.8, 0.4], [-5.8, -0.5], [-4.9, -0.5], [-4.9, -8]];
  k.slab([{ outer: steps, holes: [] }], { z: -1.1, h: 0.7, bevel: 0.03, face: tone(0.5, 0.13, 27) });
  for (const [x, y] of [[-8.05, 2.2], [-7.15, 1.3], [-6.25, 0.4], [-5.35, -0.5]]) stroke([[x - 0.4, y + 0.08], [x + 0.42, y + 0.08]], 0.34, -1.15, 0.86);
  shut(8, -6.75, -1.5, -0.4, [0.5, 0.1, 250]);
  k.slab([{ outer: [[4.9, -8], [4.9, 0.2], [8.4, 4.2], [12, 4.2], [12, -8]], holes: [] }], { z: -1.1, h: 0.7, bevel: 0.03, face: [0.88, 0.05, 84] });
  const beam = (points) => k.slab(shape.band(points, 0.34, { caps: false }), { z: -0.42, h: 0.1, bevel: 0.03, face: [0.36, 0.06, 50] });
  beam([[5.12, -8], [5.12, 0.3]]); beam([[4.9, 0.05], [12, 0.05]]); beam([[5.2, -2.9], [6.4, -0.1]]); beam([[8.3, -8], [8.3, 3.9]]); beam([[6.2, 0.2], [8.2, 2.7]]);
  stroke([[4.5, -0.35], [6.3, 1.75], [8.6, 4.4]], 0.66, -1.2, 1.0);
  shut(17, 6.85, -1.75, -0.4, [0.52, 0.12, 155]);

  // The house in the middle.
  const half = [[4.75, -8], [4.75, 0.9], [4.3, 1.02], [3.75, 1.5], [3.35, 2.4], [2.75, 3.15], [1.95, 3.4], [1.75, 3.62]], arch = Array.from({ length: 13 }, (_, i) => { const a = ((i + 0.5) / 13) * Math.PI; return [1.72 * Math.cos(a), 3.62 + 0.95 * Math.sin(a)]; }), crown = [...shape.curve(half.slice(1), 6), ...arch, ...shape.curve(half.slice(1).map(([x, y]) => [-x, y]).reverse(), 6)], outline = [half[0], ...crown, [-4.75, -8]];
  const open = { x: 0, y: 1.55, w: 2.75, h: 3.05 }, hole = shape.rounded(open.w, open.h, 0.5, [open.x, open.y]);
  k.slab(shape.combine([["add", [{ outer: outline, holes: [] }]], ["cut", hole]], { res: 70 }), { z: -0.75, h: 0.85, bevel: 0.04, face: teal, side: [0.8, 0.12, 74] });
  stroke(crown, 0.62, -0.8, 1.12);
  k.slab(shape.rounded(9.7, 0.34, 0.06), { z: 0.05, h: 0.2, bevel: 0.05, face: cream, at: [0, -0.62, 0] }); stroke([[-4.85, -0.42], [0, -0.38], [4.85, -0.42]], 0.24, 0.02, 0.36);
  // Behind the open window: warm light and the Earth.
  k.slab(shape.rounded(open.w + 1, open.h + 1, 0.3, [open.x, open.y]), { z: -1.9, h: 0.1, bevel: 0.02, face: k.lamp([0.84, 0.165, 72], 1.0) });
  k.slab(shape.combine([["add", shape.rounded(open.w + 0.5, open.h + 0.5, 0.62, [open.x, open.y])], ["cut", hole]], { res: 90 }), { z: 0.08, h: 0.16, bevel: 0.05, face: cream });
  await k.globe({ r: 1.18, rotate: [-14, -24, 10], sea: tone(0.52, 0.13, 240), land: () => [0.96, 0.03, 95], detail: 50, smooth: 0.05, at: [0, 1.36, 0.02] });
  k.slab(shape.rounded(0.42, 0.26, 0.06), { z: -0.1, h: 0.3, bevel: 0.05, face: gold, at: [0, 2.55, 0] }); k.tube([[0, 2.62, 0.05], [0, 3.3, 0.02]], 0.028, gold);
  k.glow([0, 1.5, -1.6], 4.2, [0.96, 0.1, 92], 0.75, { sharp: 1.3 }); k.glow([0, 1.5, 0.9], 9.5, [0.82, 0.16, 68], 0.2, { front: true, sharp: 1.6 });
  for (const side of [-1, 1]) {
    const hinge = k.group({ at: [side * (open.w / 2 + 0.2), open.y, 0.2] }); hinge.rotation.set(0, (side * -24 * Math.PI) / 180, 0);
    k.slab(shape.rounded(1.3, open.h, 0.1, [side * 0.68, 0]), { h: 0.13, bevel: 0.035, face: k.paper([0.58, 0.2, 25], { emissive: k.color([0.58, 0.2, 25]), emissiveIntensity: 0.16 }), parent: hinge });
    for (let i = 0; i < 9; i++) k.slab(shape.rounded(0.92, 0.11, 0.03, [side * 0.68, open.h / 2 - 0.42 - i * 0.275]), { z: 0.13, h: 0.02, bevel: 0.008, face: [0.48, 0.18, 25], parent: hinge, cast: false });
  }
  stroke([[-1.75, open.y - open.h / 2 - 0.28], [0, open.y - open.h / 2 - 0.2], [1.75, open.y - open.h / 2 - 0.28]], 0.34, 0.1, 0.52);
  // More doors below, and a string of lights.
  for (const [i, number] of [14, 3, 21].entries()) shut(number, (i - 1) * 3.02, -2.5, 0.1, [0.58, 0.2, 25]);
  for (const [i, number] of [6, 24, 11].entries()) shut(number, (i - 1) * 3.02, -5.7, 0.1, [0.58, 0.2, 25]);
  const string = [[-8.6, 0.3], [-6.6, -0.35], [-4.6, -0.02], [-2.3, -0.62], [0, -0.42], [2.3, -0.62], [4.6, -0.02], [6.6, -0.35], [8.6, 0.3]], line = shape.curve(string, 14);
  k.tube(line.map(([x, y]) => [x, y, 0.62]), 0.03, [0.25, 0.04, 260], { steps: 160 });
  const bulbs = [[0.86, 0.15, 82], [0.7, 0.2, 25], [0.8, 0.13, 225], [0.82, 0.17, 150]];
  for (const [i, { at: [x, y] }] of shape.walk(line, 0.86, 0.3).entries()) { k.ball(0.13, k.lamp(bulbs[i % 4], 1.25), { at: [x, y - 0.17, 0.62], cast: false }); k.glow([x, y - 0.17, 0.75], 1.05, bulbs[i % 4], 0.5, { front: true, sharp: 1.5 }); }
  for (let i = 0; i < 80; i++) k.glow([random.range(-8.6, 8.6), random.range(-5, 5.4), random.range(1.2, 3)], random.range(0.1, 0.3), [0.99, 0.01, 240], random.range(0.5, 1), { sharp: 1.25, front: true });
  view.tilt = 6; view.turn = -6; view.at = [0, 0.2, 0]; view.fov = 26; view.zoom = 1.04;
  look.key.from = [-0.7, 0.8, 1.0]; look.key.power = 0.78; look.sky.power = 0.42; look.key.soft = 0.08; look.reach = 12; look.vignette = 0.24;
}

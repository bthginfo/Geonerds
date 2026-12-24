/** Behind every little door waits a custom: tonight it is the straw goat from Sweden. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  const wall = tone(0.5, 0.17, 14), dark = tone(0.42, 0.15, 14), pitch = [3.32, 3.12], open = [0.1, 0.12, 3.5, 3.6];
  k.ground(k.lamp([0.9, 0.13, 82], 1.0), { z: -0.95 });
  const hole = shape.rounded(open[2], open[3], 0.16, [open[0], open[1]]);
  k.slab([...shape.sheet(hole, 44, 34)], { z: -0.95, h: 0.95, bevel: 0.03, face: wall, side: [0.72, 0.15, 60] });
  // Doors.
  const numbers = [[8, 21, 3, 17, 11], [14, 6, 24, 9, 2], [19, 1, 12, 23, 5]], faces = [tone(0.6, 0.19, 12), tone(0.68, 0.15, 42), tone(0.56, 0.12, 165), tone(0.86, 0.09, 84), tone(0.64, 0.17, 350)];
  for (const [row, line] of numbers.entries()) for (const [column, number] of line.entries()) {
    if (row === 1 && column === 2) continue;
    const x = (column - 2) * pitch[0] + open[0] + Math.sign(column - 2) * 0.26, y = (1 - row) * pitch[1] + open[1] + (1 - row) * 0.3, face = faces[(row * 2 + column * 3 + (number % 2)) % faces.length], light = face[0] > 0.8, w = 2.74, h = 2.62;
    k.slab(shape.rounded(w + 0.16, h + 0.16, 0.14), { h: 0.03, bevel: 0.01, face: dark, at: [x, y, 0] });
    k.slab(shape.rounded(w, h, 0.1), { z: 0.03, h: 0.13, bevel: 0.035, face, at: [x, y, 0] });
    const ink = light ? tone(0.45, 0.16, 14) : [0.975, 0.02, 85];
    k.slab(shape.combine([["add", shape.rounded(w - 0.3, h - 0.3, 0.07)], ["cut", shape.rounded(w - 0.4, h - 0.4, 0.05)]], { res: 70, smooth: 0 }), { z: 0.16, h: 0.015, bevel: 0, face: ink, at: [x, y, 0], cast: false });
    k.slab(k.letters(String(number), { size: 1.28 }), { z: 0.16, h: 0.07, bevel: 0.02, face: ink, at: [x, y, 0] });
    k.ball(0.11, k.shiny([0.86, 0.13, 86], { metal: 0.8, rough: 0.25 }), { at: [x + w / 2 - 0.36, y - 0.02, 0.24] });
    // Snow on the upper edge.
    const crest = []; for (let i = 0; i <= 24; i++) crest.push([-w / 2 - 0.1 + ((w + 0.2) * i) / 24, h / 2 - 0.12 - 0.17 * Math.abs(Math.sin(i * 0.62 + number))]);
    k.slab(shape.buffer([{ outer: [...crest, [w / 2 + 0.1, h / 2 + 0.16], [-w / 2 - 0.1, h / 2 + 0.16]], holes: [] }], 0.05, { res: 80 }), { z: 0.05, h: 0.22, bevel: 0.08, round: 4, face: [0.985, 0.008, 240], at: [x, y, 0] });
  }
  // The open door swings to the left.
  const hinge = k.group({ at: [open[0] - open[2] / 2 + 0.02, open[1], 0.03] }); hinge.rotation.set(0, (-118 * Math.PI) / 180, 0);
  k.slab(shape.rounded(open[2] - 0.08, open[3] - 0.08, 0.12, [open[2] / 2, 0]), { h: 0.13, bevel: 0.03, face: k.paper([0.86, 0.15, 78], { emissive: k.color([0.86, 0.15, 74]), emissiveIntensity: 0.55 }), parent: hinge });
  // Inside.
  const symbol = "🐐", canvas = document.createElement("canvas"); canvas.width = canvas.height = 512; const pen = canvas.getContext("2d"); pen.font = "380px 'Noto Color Emoji'"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText(symbol, 256, 276);
  const size = 3.05, stamp = (ctx, dx = 0, dy = 0) => { ctx.save(); ctx.translate(dx, dy); ctx.scale(1, -1); ctx.drawImage(canvas, -0.5, -0.5, 1, 1); ctx.restore(); };
  const rim = shape.trace([-0.6, -0.6, 0.6, 0.6], (ctx) => { for (let i = 0; i < 28; i++) stamp(ctx, 0.035 * Math.cos((i / 28) * Math.PI * 2), 0.035 * Math.sin((i / 28) * Math.PI * 2)); stamp(ctx); }, { res: 260, minArea: 0.01 }).map(({ outer }) => ({ outer, holes: [] }));
  const goat = k.group({ at: [open[0] + 0.12, open[1] - 0.12, -0.42], rot: [0, 0, 4], size });
  k.slab(rim, { h: 0.03, bevel: 0.006, face: accent.paper, parent: goat });
  k.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: k.texture(512, 512, (ctx) => ctx.drawImage(canvas, 0, 0)), transparent: true, depthWrite: false })), { at: [0, 0, 0.0325], parent: goat, cast: false });
  k.glow([open[0], open[1], 0.8], 9.5, [0.86, 0.14, 74], 0.2, { front: true, sharp: 1.6 });
  view.tilt = 9; view.turn = 24; view.at = [0.1, 0.1, 0]; view.fov = 28; view.zoom = 1.06;
  look.key.from = [-0.72, 0.8, 1.0]; look.key.soft = 0.08; look.vignette = 0.24;
}

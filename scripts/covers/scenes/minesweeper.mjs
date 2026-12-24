/** A minefield over a map of South-East Asia: numbers, a flag, and one tile that hides more than a number. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  k.ground(tone(0.33, 0.08));
  const step = 1.62, columns = 13, rows = 9, mines = new Set(["7,3", "4,5", "9,5", "5,1", "10,2", "8,7", "2,3", "1,6", "11,6", "3,8"]), half = [(columns - 1) / 2, (rows - 1) / 2];
  const count = (x, y) => { let sum = 0; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (mines.has(`${x + dx},${y + dy}`)) sum++; return sum; };
  // Open everything reachable from an empty cell, as in the game.
  const open = new Set(), queue = [[7, 5], [6, 3], [5, 3], [6, 4], [8, 3], [8, 4], [7, 2]];
  while (queue.length) { const [x, y] = queue.pop(), key = `${x},${y}`; if (open.has(key) || mines.has(key) || x < 0 || y < 0 || x >= columns || y >= rows) continue; open.add(key); if (!count(x, y)) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) queue.push([x + dx, y + dy]); }
  const board = k.group({ rot: [0, 0, 11] }), place = (x, y) => [(x - half[0]) * step, (half[1] - y) * step];
  const earth = await k.world(50, 0.03), map = k.chart(k.geo.geoMercator().rotate([-112, 0]), { fit: { type: "MultiPoint", coordinates: [[95, 1], [131, 1], [112, 16], [112, -11]] }, box: [21, 15], clip: [22, 16] });
  const land = map.shape(earth.land(), 0.02), across = [columns * step, rows * step];
  k.slab(shape.rounded(...across, 0.2), { h: 0.1, bevel: 0, face: tone(0.86, 0.055, 225), parent: board });
  const cells = [...open].map((key) => key.split(",").map(Number)), window = cells.map(([x, y]) => shape.rounded(step - 0.05, step - 0.05, 0.05, place(x, y))[0]);
  k.slab(shape.combine([["add", land], ["keep", window]], { box: [-across[0] / 2, -across[1] / 2, across[0] / 2, across[1] / 2], res: 60, smooth: 0 }), { z: 0.1, h: 0.05, bevel: 0.012, face: [0.95, 0.045, 95], parent: board });
  const colours = [null, [0.52, 0.2, 258], [0.55, 0.16, 150], [0.58, 0.22, 27], [0.45, 0.18, 295]], tile = shape.rounded(step - 0.09, step - 0.09, 0.2);
  const [liftX, liftY] = [7, 3];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const at = place(x, y), n = count(x, y);
    if (open.has(`${x},${y}`)) { if (n) k.slab(k.letters(String(n), { size: 0.88 }), { z: 0.15, h: 0.13, bevel: 0.03, face: colours[n], parent: board, at: [...at, 0] }); continue; }
    const lifted = x === liftX && y === liftY, shade = tone(0.6 + ((x * 7 + y * 3) % 4) * 0.014, 0.125, 232);
    if (!lifted) { k.slab(tile, { z: 0.1, h: 0.62, bevel: 0.13, round: 5, face: shade, parent: board, at: [...at, 0] }); continue; }
    const hinge = k.group({ parent: board, at: [at[0] - 0.2, at[1] + 1.02, 1.32], rot: [54, 8, 6] });
    k.slab(tile, { h: 0.62, bevel: 0.13, round: 5, face: shade, parent: hinge });
    const bomb = k.group({ parent: board, at: [at[0], at[1] - 0.05, 0.72] }), black = k.shiny([0.24, 0.025, 260], { rough: 0.28, coat: 0.6, reflect: 0.9 });
    k.ball(0.55, black, { parent: bomb });
    for (const [a, b] of [[0, 0], [60, 0], [120, 0], [180, 0], [240, 0], [300, 0], [30, 48], [150, 48], [270, 48], [0, 90]]) { const spike = k.rod(0.085, 0.76, black, { top: 0.05, parent: bomb }); const c = Math.cos((b * Math.PI) / 180); k.upright(spike, [Math.cos((a * Math.PI) / 180) * c, Math.sin((a * Math.PI) / 180) * c, Math.sin((b * Math.PI) / 180) + 0.001]); }
  }
  const [fx, fy] = place(4, 5), pole = k.group({ parent: board, at: [fx, fy, 0.7], size: 1.38 });
  k.rod(0.05, 1.75, [0.97, 0.005, 240], { parent: pole });
  k.slab(shape.ellipse(0.26), { h: 0.1, bevel: 0.03, face: [0.97, 0.005, 240], parent: pole });
  const cloth = k.slab([{ outer: [[0, 0], [1.05, 0.42], [0, 0.86]], holes: [] }], { h: 0.08, bevel: 0.02, face: k.paper([0.66, 0.22, 27], { emissive: k.color([0.62, 0.22, 27]), emissiveIntensity: 0.42 }), parent: pole }); cloth.rotation.set(Math.PI / 2, 0, 0); cloth.position.set(0.03, 0.04, 0.9);
  view.tilt = 38; view.at = [0.25, -0.2, 0.3]; view.zoom = 1.18; look.key.soft = 0.085;
}

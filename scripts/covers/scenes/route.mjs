/** From the Atlantic to the Indian Ocean, one border after the other. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  k.ground(tone(0.84, 0.13, 82));
  const earth = await k.world(50, 0.012), way = { NAM: [0.62, 0.115, 200], BWA: [0.67, 0.2, 28], ZWE: [0.6, 0.18, 288], MOZ: [0.66, 0.15, 152] };
  const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-24.4, 21.4]), { fit: { type: "MultiPoint", coordinates: [[11.8, -21], [37.6, -21], [24, -13], [24, -29]] }, box: [13.4, 10.6], at: [-0.5, -0.2], clip: [40, 30] });
  const rest = ["AGO", "ZMB", "MWI", "TZA", "ZAF", "LSO", "SWZ", "COD", "KEN", "MDG", "COG", "GAB", "UGA", "RWA", "BDI"];
  const all = map.shape(earth.join([...rest, ...Object.keys(way)]), 0.03);
  k.slab(shape.buffer(all, 0.34, { box: [-15, -13, 15, 15], blur: 0.1, res: 36 }), { h: 0.08, bevel: 0.02, face: tone(0.9, 0.095, 88) });
  k.slab(all, { z: 0.08, h: 0.2, bevel: 0.04, face: [0.95, 0.04, 85] });
  for (const [code, face] of Object.entries(way)) k.slab(map.shape(earth.get(code), 0.03), { z: 0.2, h: 0.62, bevel: 0.07, round: 3, inset: 0.02, face });
  const top = 0.83, road = shape.curve([[14.9, -22.6], [17.1, -22.3], [19.8, -22.9], [22.2, -21.3], [25.4, -21.9], [27.6, -20.9], [29.2, -19.2], [31.3, -18.6], [33.2, -19.6], [34.5, -19.2]].map(([lon, lat]) => map.at(lon, lat)), 16);
  const [start, end] = [road[0], road[road.length - 1]];
  k.slab(shape.band(road, 0.5), { z: top - 0.01, h: 0.03, bevel: 0.006, face: [0.98, 0.012, 85] });
  for (const { at, angle } of shape.walk(road, 0.62, 0.3)) k.slab(shape.rounded(0.34, 0.09, 0.03), { z: top + 0.018, h: 0.012, bevel: 0, face: tone(0.62, 0.1, 55), at: [...at, 0], rot: [0, 0, angle] });
  // The van.
  const spots = shape.walk(road, 0.05), here = spots[Math.round(spots.length * 0.47)], van = k.group({ at: [here.at[0], here.at[1], top + 0.02], rot: [0, 0, here.angle + 4], size: 1.62 });
  const white = [0.985, 0.006, 90], red = [0.7, 0.18, 40], glass = k.shiny([0.36, 0.06, 240], { rough: 0.15, reflect: 1.2 }), slice = (points, face, width, bevel = 0.05) => k.stand([{ outer: points, holes: [] }], { at: [0, width / 2, 0], h: width, bevel, round: 3, face, parent: van });
  slice([[-1.12, 0.2], [1.1, 0.2], [1.18, 0.34], [1.14, 0.7], [-1.12, 0.7]], accent.sun, 1.04);
  slice([[-1.12, 0.68], [1.13, 0.68], [0.78, 1.26], [0.62, 1.36], [-0.98, 1.36], [-1.12, 1.2]], white, 1.0, 0.07);
  for (const [a, b, c] of [[-0.98, -0.42, -0.42], [-0.3, 0.26, 0.26], [0.38, 0.92, 0.68]]) slice([[a, 0.76], [b, 0.76], [c, 1.18], [a, 1.18]], glass, 1.03, 0.012);
  const screen = k.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.84, 0.5), glass), { parent: van, at: [0.985, 0, 0.97] }); screen.rotation.y = -Math.atan2(0.35, 0.58);
  for (const x of [-0.68, 0.7]) for (const y of [-0.46, 0.46]) { k.add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 40), k.paper([0.27, 0.02, 260])), { parent: van, at: [x, y, 0.25] }); k.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 32), k.paper(white)), { parent: van, at: [x, y, 0.25] }); }
  for (const y of [-0.36, 0.36]) k.ball(0.09, k.lamp([0.96, 0.08, 95]), { parent: van, at: [1.15, y, 0.5] });
  for (const [x, y, w, d, h, face] of [[-0.55, 0.08, 0.66, 0.7, 0.3, red], [0.16, -0.05, 0.5, 0.56, 0.24, [0.62, 0.12, 215]]]) k.slab(shape.rounded(w, d, 0.07), { z: 1.4, h, bevel: 0.04, round: 3, face, parent: van, at: [x, y, 0] });
  // Start and finish.
  const pole = async (at, print, height, wide) => { const post = k.group({ at: [at[0], at[1], top] }); k.slab(shape.ellipse(0.26), { h: 0.1, bevel: 0.03, face: white, parent: post }); k.rod(0.055, height, white, { parent: post }); k.ball(0.11, accent.sun, { parent: post, at: [0, 0, height] }); const cloth = await k.flagCloth(print, { height: wide, fold: 0.12, waves: 1.1, shine: 0.45, parent: post, at: [0, 0, 0] }); const w = wide * cloth.material.map.userData.ratio; cloth.rotation.set(Math.PI / 2, 0, 0); cloth.position.set(w / 2 + 0.05, 0, height - wide / 2 - 0.12); return post; };
  const checks = k.texture(960, 640, (ctx, w, h) => { for (let x = 0; x < 6; x++) for (let y = 0; y < 4; y++) { ctx.fillStyle = (x + y) % 2 ? "#fdfcfa" : "#1c1d24"; ctx.fillRect((x * w) / 6, (y * h) / 4, w / 6 + 1, h / 4 + 1); } });
  checks.userData = { ratio: 1.5 };
  await pole(start, "na", 2.5, 1.2);
  await pole(end, checks, 3, 1.45);
  view.tilt = 47; view.turn = 3; view.at = [0.35, 0.05, 0.75]; view.zoom = 1.12; view.fov = 28; look.key.soft = 0.085; look.key.from = [-0.85, -0.12, 1.05];
}

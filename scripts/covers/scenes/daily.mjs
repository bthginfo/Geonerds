/** A new day: the sun comes up behind the edge of the Earth. */
export default async function cover(k) {
  const { view, look, shape } = k;
  const sun = [0.6, 0.15];
  k.scene.background = k.color([0.55, 0.16, 28]);
  const sky = [[9.6, [0.64, 0.185, 34]], [7.9, [0.71, 0.18, 44]], [6.3, [0.78, 0.165, 56]], [4.85, [0.85, 0.15, 71]], [3.5, [0.91, 0.125, 84]]];
  k.slab(shape.rounded(26, 18, 0.1), { z: -2.2, h: 0.1, face: [0.57, 0.175, 28] });
  // Rings of paper around the sun, the inner ones nearer.
  for (const [i, [r, face]] of sky.entries()) k.slab(shape.ellipse(r, r, sun, 180), { z: -2 + i * 0.3, h: 0.12, bevel: 0.03, face });
  for (let i = 0; i < 24; i++) { const a = (i * 15 * Math.PI) / 180, long = i % 2 ? 3.02 : 3.26, half = 0.062; const at = (r, d) => [sun[0] + r * Math.cos(a + d), sun[1] + r * Math.sin(a + d)]; k.slab([{ outer: [at(2.42, -half), at(2.42, half), at(long, half * 0.25), at(long, -half * 0.25)], holes: [] }], { z: -0.68, h: 0.08, bevel: 0.02, face: [0.985, 0.06, 95] }); }
  k.slab(shape.ellipse(2.15, 2.15, sun, 140), { z: -0.5, h: 0.2, bevel: 0.07, round: 4, face: k.lamp([0.995, 0.03, 96], 1.12) });
  // The Earth: still night on this side, the first light on its rim.
  const R = 12.5, middle = [0, -12.9, 0], rotate = [-18, 12, 8], globe = await k.globe({ r: R, rotate, sea: [0.2, 0.055, 268], land: [0.31, 0.06, 285], detail: 50, smooth: 0.02, lift: 0.0045, at: middle });
  const { countries } = await k.json("/src/data/country-cities.json");
  for (const cities of Object.values(countries)) for (const { lo, la, p } of cities) {
    if (p < 2.2e5 || k.geo.geoDistance([lo, la], [18, 30]) > 0.75) continue;
    const at = globe.userData.over(lo, la, 0.13).map((value, axis) => value + middle[axis]);
    if (at[1] < -5.6) continue;
    k.glow(at, 0.14 + p ** 0.25 * 0.0052, [0.85, 0.14, 72], 0.75, { sharp: 1.7, front: true });
  }
  const rim = shape.curve(Array.from({ length: 41 }, (_, i) => { const a = ((90 - 42 + i * 2.1) * Math.PI) / 180; return [middle[0] + (R + 0.04) * Math.cos(a), middle[1] + (R + 0.04) * Math.sin(a)]; }), 4);
  for (const { at } of shape.walk(rim, 0.16)) { const near = Math.exp(-((at[0] - sun[0]) ** 2) / 16); k.glow([at[0], at[1], 0.4], 0.75 + near * 0.9, [0.9, 0.13, 75], 0.05 + near * 0.16, { front: true, sharp: 1.6 }); }
  // Morning clouds.
  const cloud = (x, y, z, size, face, flip = 1) => k.slab(shape.combine([["add", shape.rounded(3.4, 0.62, 0.31, [0, 0])], ["add", shape.ellipse(0.62, 0.62, [-0.55 * flip, 0.28])], ["add", shape.ellipse(0.86, 0.86, [0.38 * flip, 0.42])], ["cut", [{ outer: [[-3, -2], [3, -2], [3, -0.31], [-3, -0.31]], holes: [] }]]], { res: 70 }), { h: 0.14, bevel: 0.04, round: 3, face, at: [x, y, z], size });
  cloud(-5.6, 2.35, 0.1, 1.05, [0.985, 0.03, 80]); cloud(5.9, 3.35, -0.2, 0.9, [0.97, 0.05, 72], -1); cloud(5.35, 0.75, 0.5, 0.72, [0.985, 0.03, 80]);
  look.key.from = [-0.55, 0.8, 1.15]; look.key.soft = 0.08; look.reach = 12; look.vignette = 0.12;
  view.at = [0, 0, 0]; view.fov = 20;
}

/** Squared paper, a pencil, and the outline of Australia almost closed. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.6, 0.115));
  const sheet = k.group({ rot: [0, 0, 6] });
  k.slab(shape.rounded(14.6, 10.4, 0.18), { h: 0.05, bevel: 0.01, face: [0.93, 0.02, 230], parent: sheet, at: [0.5, -0.45, 0], rot: [0, 0, -5] });
  k.slab(shape.rounded(14.6, 10.4, 0.18), { z: 0.05, h: 0.05, bevel: 0.01, face: [0.988, 0.005, 95], parent: sheet });
  k.print((ctx) => {
    ctx.strokeStyle = k.css([0.8, 0.065, 235]); ctx.lineWidth = 0.028;
    for (let x = -7; x <= 7.01; x += 0.62) { ctx.beginPath(); ctx.moveTo(x, -5.2); ctx.lineTo(x, 5.2); ctx.stroke(); }
    for (let y = -4.96; y <= 5; y += 0.62) { ctx.beginPath(); ctx.moveTo(-7.3, y); ctx.lineTo(7.3, y); ctx.stroke(); }
    ctx.strokeStyle = k.css([0.72, 0.15, 22]); ctx.lineWidth = 0.04; ctx.beginPath(); ctx.moveTo(-6.05, -5.2); ctx.lineTo(-6.05, 5.2); ctx.stroke();
  }, { area: [14.6, 10.4], z: 0.103, parent: sheet, res: 130 });
  const earth = await k.world(110), map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-134, 26]), { fit: earth.get("AUS"), box: [11.2, 8.2], at: [0.3, 0.15], clip: null });
  const [main] = shape.largest(shape.buffer(shape.largest(map.shape(earth.get("AUS"))), 0, { blur: 0.11, res: 80 }));
  // Start in the north-east and go round against the clock, a little shaky like a real hand.
  let ring = shape.signedArea(main.outer) > 0 ? main.outer : [...main.outer].reverse();
  const first = ring.reduce((best, [x, y], i) => (x * 0.5 + y > ring[best][0] * 0.5 + ring[best][1] ? i : best), 0);
  ring = [...ring.slice(first), ...ring.slice(0, first)];
  const calm = shape.simplify(ring, 0.03), smooth = shape.curve(calm, 10, true).map(([x, y], i) => [x + Math.sin(i * 0.05) * 0.03 + Math.sin(i * 0.13 + 1) * 0.02, y + Math.cos(i * 0.043) * 0.03 + Math.sin(i * 0.11) * 0.02]);
  const stop = Math.round(smooth.length * 0.79), drawn = smooth.slice(0, stop), open = [...smooth.slice(stop), smooth[0]], graphite = [0.33, 0.045, 255];
  const stroke = (line, width) => k.slab(shape.trace([-7.2, -5.2, 7.2, 5.2], (ctx) => { ctx.strokeStyle = "#000"; line.slice(1).forEach(([x, y], i) => { ctx.lineWidth = width * (1 + 0.22 * Math.sin(i * 0.07) + 0.1 * Math.sin(i * 0.31)); ctx.beginPath(); ctx.moveTo(...line[i]); ctx.lineTo(x, y); ctx.stroke(); }); }, { res: 110 }), { z: 0.104, h: 0.022, bevel: 0.008, face: graphite, parent: sheet, cast: false });
  stroke(drawn, 0.17);
  k.slab([{ outer: smooth, holes: [] }], { z: 0.1, h: 0.003, bevel: 0, face: [0.955, 0.035, 95], parent: sheet, cast: false });
  for (const { at, angle } of shape.walk(open, 0.36, 0.3)) k.slab(shape.rounded(0.17, 0.085, 0.04), { z: 0.104, h: 0.01, bevel: 0, face: [0.7, 0.04, 245], parent: sheet, at: [...at, 0], rot: [0, 0, angle], cast: false });
  // The pencil stands on the last point.
  const [px, py] = drawn[drawn.length - 1], pencil = k.group({ parent: sheet, at: [px, py, 0.12] }), body = k.group({ parent: pencil });
  body.rotation.set(0, 0, 0); body.rotation.order = "ZXY"; body.rotation.z = (-52 * Math.PI) / 180; body.rotation.x = (-57 * Math.PI) / 180;
  const cone = (from, to, z0, z1, material, sides = 48) => { const geometry = new k.THREE.CylinderGeometry(to, from, z1 - z0, sides, 1); geometry.rotateX(Math.PI / 2); geometry.translate(0, 0, (z0 + z1) / 2); return k.add(new k.THREE.Mesh(geometry, k.paper(material, sides < 10 ? { flatShading: true } : {})), { parent: body }); };
  cone(0.035, 0.19, 0, 0.5, [0.28, 0.02, 260]);
  cone(0.19, 0.6, 0.5, 1.8, [0.86, 0.07, 72]);
  cone(0.62, 0.62, 1.78, 10.4, accent.sun, 6);
  cone(0.63, 0.63, 10.4, 11.3, [0.8, 0.01, 250]);
  cone(0.6, 0.6, 11.3, 12.4, [0.72, 0.15, 18]);
  view.tilt = 14; view.at = [0.1, 0.05, 0]; look.key.soft = 0.07; look.key.from = [-0.8, 0.6, 1.1];
}

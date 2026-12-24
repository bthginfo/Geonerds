/** Tug of war between two globes, a pool of water between them. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  const V = (values) => new THREE.Vector3(...values);
  k.scene.background = k.color([0.8, 0.12, 60]);
  const rays = (side) => { const parts = [], middle = [0, 2.6]; for (let i = 0; i < 9; i++) { const a = ((side < 0 ? 90 : -90) + i * 20 + 3) * (Math.PI / 180), b = a + (10 * Math.PI) / 180; parts.push({ outer: [middle, [middle[0] + 24 * Math.cos(a), middle[1] + 24 * Math.sin(a)], [middle[0] + 24 * Math.cos(b), middle[1] + 24 * Math.sin(b)]], holes: [] }); } return parts; };
  const wall = (side) => [{ outer: [[side * 0.35, 16], [side * 22, 16], [side * 22, -10], [0, -10]], holes: [] }];
  k.stand(wall(-1), { at: [0, 6, 0], h: 0.1, bevel: 0, face: [0.72, 0.115, 238] }); k.stand(rays(-1), { at: [0, 5.86, 0], h: 0.06, bevel: 0.01, face: [0.78, 0.1, 234] });
  k.stand(wall(1), { at: [0, 6, 0], h: 0.1, bevel: 0, face: tone(0.8, 0.14, 62) }); k.stand(rays(1), { at: [0, 5.86, 0], h: 0.06, bevel: 0.01, face: tone(0.86, 0.125, 74) });
  // Two banks and the pool.
  const box = (x0, x1, y0, y1, z0, z1, face) => k.add(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), k.paper(face)), { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  box(-16, -1.3, -2.6, 6, -4, -0.4, [0.42, 0.13, 255]); box(-16, -1.17, -2.72, 6, -0.4, 0, [0.62, 0.17, 252]);
  box(1.3, 16, -2.6, 6, -4, -0.4, [0.5, 0.14, 38]); box(1.17, 16, -2.72, 6, -0.4, 0, [0.76, 0.17, 55]);
  box(-1.4, 1.4, -2.45, 6, -4, -0.95, [0.72, 0.125, 220]);
  for (const [y, z, x] of [[-2.5, -0.78, 0], [-1.2, -0.82, 0.3], [0.4, -0.86, -0.2]]) { const crest = Array.from({ length: 41 }, (_, i) => { const px = -1.55 + (i / 40) * 3.1; return [px, z + 0.13 * Math.abs(Math.sin((px + x) * 3.1))]; }); k.stand([{ outer: [[-1.55, -4], ...crest, [1.55, -4]], holes: [] }], { at: [0, y, 0], h: 0.07, bevel: 0.01, face: y < -2 ? [0.7, 0.13, 222] : [0.83, 0.09, 212] }); }
  // The rope with its marker, already closer to the left.
  const twist = k.texture(64, 64, (ctx, w, h) => { ctx.fillStyle = k.css([0.87, 0.075, 80]); ctx.fillRect(0, 0, w, h); ctx.strokeStyle = k.css([0.62, 0.09, 62]); ctx.lineWidth = 9; for (const x of [-64, 0, 64]) { ctx.beginPath(); ctx.moveTo(x, h); ctx.lineTo(x + 64, 0); ctx.stroke(); } });
  twist.wrapS = twist.wrapT = THREE.RepeatWrapping; twist.repeat.set(46, 2);
  k.tube([[-14, 0, 1.7], [-7, 0, 2.05], [-2.6, 0, 2.55], [0, 0, 2.6], [2.6, 0, 2.55], [7, 0, 2.05], [14, 0, 1.7]], 0.17, new THREE.MeshLambertMaterial({ map: twist }), { steps: 400 });
  const red = k.paper(accent.red, { emissive: k.color(accent.red), emissiveIntensity: 0.25 }), knot = k.group({ at: [-0.32, -0.12, 2.6], rot: [0, 6, 0] });
  k.ball(0.33, red, { parent: knot });
  for (const side of [-1, 1]) k.stand([{ outer: [[0, 0.05], [side * 0.34, 0], [side * 0.62, -1.35], [side * 0.34, -1.16], [side * 0.12, -1.5]], holes: [] }], { at: [0, -0.16 - side * 0.05, -0.1], h: 0.07, bevel: 0.02, face: red, parent: knot });
  /** A globe with arms and legs; `side` is where it stands. */
  const player = async (side, { rotate, sea, land, shirt, trousers, band }) => {
    const p = (x, y, z) => [side * (x - 0.42), y, z], limb = (points, r, face) => { k.tube(points, r, face, { steps: 40 }); for (const end of [points[0], points[points.length - 1]]) k.ball(r, face, { at: end }); };
    const hip = p(3.45, 0, 1.3), chest = p(4.0, 0, 2.55), head = p(4.35, 0, 4.55), r = 1.72, white = [0.985, 0.005, 90];
    limb([hip, chest], 0.66, shirt);
    limb([p(3.5, -0.32, 1.15), p(2.85, -0.42, 1.0), p(2.5, -0.42, 0.26)], 0.27, trousers); limb([p(3.5, 0.32, 1.15), p(3.95, 0.42, 0.75), p(4.15, 0.42, 0.24)], 0.27, trousers);
    for (const [x, y] of [[2.32, -0.42], [3.95, 0.42]]) k.ball(0.36, white, { at: p(x, y, 0.2), size: [1.45, 0.95, 0.62] });
    limb([p(3.95, -0.6, 2.85), p(3.05, -0.8, 2.5), p(2.3, -0.2, 2.56)], 0.2, shirt); limb([p(3.95, 0.6, 2.85), p(3.35, 0.7, 2.6), p(2.95, 0.15, 2.5)], 0.2, shirt);
    k.ball(0.36, white, { at: p(2.22, -0.06, 2.55), size: [1, 1.05, 1.05] }); k.ball(0.36, white, { at: p(2.9, -0.04, 2.5), size: [1, 1.05, 1.05] });
    const skull = k.group({ at: head, rot: [0, side * 13, 0] });
    await k.globe({ r, rotate, sea, land, detail: 110, lift: 0.022, rot: [90, 0, 0], parent: skull });
    const zone = Array.from({ length: 9 }, (_, i) => { const a = ((25 + i * 2.4) * Math.PI) / 180; return [1.045 * r * Math.cos(a), 1.045 * r * Math.sin(a)]; });
    k.lathe([[0.99 * zone[0][0], zone[0][1]], ...zone, [0.98 * zone[8][0], zone[8][1]]], band, { parent: skull });
    // The face looks at the rope, half turned to us.
    const middle = side < 0 ? -52 : -128;
    const pin = (object, azimuth, elevation, reach = 1.0, roll = 0) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180, n = V([Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]), right = new THREE.Vector3().crossVectors(V([0, 0, 1]), n).normalize(), up = new THREE.Vector3().crossVectors(n, right); object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n)); object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V([0, 0, 1]), (roll * Math.PI) / 180)); object.position.copy(n.multiplyScalar(r * reach)); skull.add(object); };
    for (const d of [-17, 17]) {
      const eye = k.group(); k.ball(0.4, k.paper(white, { emissive: k.color(white), emissiveIntensity: 0.2 }), { parent: eye, size: [0.82, 1, 0.42] }); k.ball(0.2, k.shiny([0.2, 0.03, 260], { rough: 0.15, reflect: 0.8 }), { parent: eye, at: [-side * 0.1, -0.04, 0.12], size: [0.9, 1.1, 0.4] }); pin(eye, middle + d, 4, 0.985);
      const brow = k.slab(shape.rounded(0.72, 0.19, 0.09), { h: 0.14, bevel: 0.05, round: 3, face: [0.26, 0.04, 260] }); pin(brow, middle + d, 19.5, 1.0, d > 0 ? 17 : -17);
    }
    const mouth = k.group(); k.slab(shape.rounded(0.98, 0.42, 0.18), { h: 0.1, bevel: 0.03, face: [0.26, 0.04, 260], parent: mouth }); k.slab(shape.rounded(0.84, 0.28, 0.1), { z: 0.09, h: 0.05, bevel: 0.01, face: k.paper(white, { emissive: k.color(white), emissiveIntensity: 0.2 }), parent: mouth });
    for (const x of [-0.21, 0, 0.21]) k.slab(shape.rounded(0.035, 0.28, 0.01, [x, 0]), { z: 0.135, h: 0.015, bevel: 0, face: [0.5, 0.03, 260], parent: mouth, cast: false });
    pin(mouth, middle, -18, 0.99);
  };
  await player(-1, { rotate: [30, -18, 0], sea: [0.62, 0.16, 250], land: [0.8, 0.15, 145], shirt: [0.5, 0.19, 260], trousers: [0.34, 0.09, 262], band: [0.985, 0.005, 90] });
  await player(1, { rotate: [82, -8, 0], sea: [0.82, 0.14, 70], land: [0.66, 0.18, 38], shirt: [0.66, 0.2, 32], trousers: [0.38, 0.09, 32], band: [0.985, 0.005, 90] });
  view.tilt = 81; view.at = [0, 0, 2.65]; view.fov = 24; view.zoom = 1.12;
  look.key.from = [-0.7, -0.85, 1.15]; look.key.soft = 0.09; look.sky.axis = [0, -0.8, 0.5]; look.reach = 13; look.centre = [0, 1, 2];
}

/** A cargo plane high above the round Earth; its parcel sails down to the light on the coast. */
export default async function cover(k) {
  const { view, look, tone, shape, random, THREE } = k;
  const R = 26, spot = [-61, 8];
  k.scene.background = k.color([0.86, 0.07, 228]);
  await k.globe({ r: R, rotate: [-spot[0], -spot[1], 0], sea: tone(0.58, 0.135, 238), land: [0.8, 0.12, 140], lines: tone(0.63, 0.12, 236), detail: 50, smooth: 0.02, lift: 0.0045, at: [0, 0, -R] });
  const lay = (x, y, height) => [x, y, Math.sqrt((R + height) ** 2 - x * x - y * y) - R];
  // Clouds of paper.
  const fluff = k.paper([0.99, 0.006, 230], { emissive: k.color([0.93, 0.03, 232]), emissiveIntensity: 0.32 });
  const cloud = (x, y, height, size) => {
    const puffs = Array.from({ length: 5 }, (_, i) => shape.ellipse(random.range(0.55, 0.95) * (i === 2 ? 1.25 : 1), random.range(0.5, 0.78), [(i - 2) * 0.72, random.range(-0.2, 0.25)], 48));
    const body = shape.combine(puffs.map((puff) => ["add", puff]), { res: 60 }), holder = k.group({ at: lay(x, y, height), size });
    k.slab(body, { h: 0.3, bevel: 0.1, round: 4, face: fluff, parent: holder });
    k.slab(shape.scale(body, 0.62), { z: 0.3, h: 0.24, bevel: 0.08, round: 4, face: fluff, parent: holder });
  };
  for (const [x, y, height, size] of [[-6.6, 3.1, 1.2, 1.15], [6.9, 5.6, 1.3, 1.2], [-4.4, -3.6, 1.5, 1.25], [7.3, -0.6, 1.1, 0.95], [-0.6, 7.6, 1.1, 1.1], [-10.5, 7.9, 1, 1.4], [2.6, 10.6, 1, 1.3]]) cloud(x, y, height, size);
  // The plane: nose along +y, up is +z.
  const plane = k.group({ at: [-0.5, -0.15, 4.4], rot: [2, 14, -56], size: 1.02 }), white = k.shiny([0.985, 0.004, 230], { rough: 0.35, coat: 0.3, reflect: 0.35 }), orange = k.shiny([0.7, 0.19, 45], { rough: 0.35, coat: 0.3, reflect: 0.4 }), dark = k.shiny([0.3, 0.05, 250], { rough: 0.2, reflect: 0.8 });
  const along = (profile, material, extra = {}) => { const part = k.lathe(profile, material, { parent: plane, ...extra }); part.rotation.x = -Math.PI / 2; return part; };
  along([[0, 3.35], [0.2, 3.28], [0.42, 3.05], [0.6, 2.6], [0.66, 2.0], [0.66, -0.9], [0.5, -2.2], [0.24, -3.3], [0.12, -3.6], [0, -3.62]].reverse(), white);
  along([[0.672, -0.35], [0.672, 0.05]], orange); along([[0.672, 0.2], [0.672, 0.3]], orange);
  const wing = (points, material, height, h = 0.16) => { for (const side of [1, -1]) k.slab([{ outer: points.map(([x, y]) => [x * side, y]), holes: [] }], { h, bevel: 0.06, round: 4, face: material, z: height, parent: plane }); };
  wing([[0.1, 1.55], [4.1, 0.85], [4.25, 0.35], [4.1, 0.15], [0.1, 0.05]], white, 0.42);
  wing([[3.35, 0.99], [4.12, 0.86], [4.27, 0.35], [4.12, 0.14], [3.35, 0.115]], orange, 0.41, 0.19);
  wing([[0.05, -2.45], [1.55, -2.95], [1.6, -3.3], [0.05, -3.35]], white, 0.12, 0.12);
  const fin = k.slab([{ outer: [[-2.2, 0.35], [-3.05, 1.75], [-3.5, 1.75], [-3.4, 0.1]], holes: [] }], { h: 0.14, bevel: 0.05, round: 4, face: k.paper([0.7, 0.19, 45], { emissive: k.color([0.7, 0.19, 45]), emissiveIntensity: 0.4 }), z: -0.07, parent: plane });
  fin.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  for (const x of [-1.75, 1.75]) {
    along([[0, 1.95], [0.14, 1.9], [0.3, 1.6], [0.3, 0.5], [0.1, 0.05], [0, 0.05]].reverse(), orange, { at: [x, 0, 0.38] });
    const disc = k.add(new THREE.Mesh(new THREE.CircleGeometry(0.98, 48), k.paper([0.96, 0.01, 230], { transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })), { parent: plane, at: [x, 1.86, 0.38], cast: false }); disc.rotation.x = Math.PI / 2;
  }
  const glass = along([[0.3, 3.04], [0.52, 2.72], [0.63, 2.42]].reverse(), dark); glass.scale.set(1.012, 1.012, 1);
  // The parcel under its parachute.
  const drop = k.group({ at: [4.35, -2.55, 3.1], rot: [-34, 6, -9], size: 1.05 });
  const crown = new THREE.SphereGeometry(1.42, 64, 24, 0, Math.PI * 2, 0, Math.PI * 0.42); crown.rotateX(Math.PI / 2);
  const stripes = k.texture(512, 8, (ctx, w, h) => { for (let i = 0; i < 12; i++) { ctx.fillStyle = k.css(i % 2 ? [0.99, 0.004, 90] : [0.7, 0.19, 45]); ctx.fillRect((i * w) / 12, 0, w / 12 + 1, h); } });
  k.add(new THREE.Mesh(crown, new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide })), { parent: drop, at: [0, 0, 0.6] });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.tube([[1.36 * Math.cos(a), 1.36 * Math.sin(a), 0.98], [0.1 * Math.cos(a), 0.1 * Math.sin(a), -0.62]], 0.018, [0.95, 0.01, 90], { steps: 4, parent: drop }); }
  k.slab(shape.rounded(0.95, 0.95, 0.07), { z: -1.5, h: 0.86, bevel: 0.05, round: 3, face: [0.74, 0.085, 66], parent: drop });
  for (const band of [shape.rounded(0.2, 0.97, 0.01), shape.rounded(0.97, 0.2, 0.01)]) k.slab(band, { z: -1.505, h: 0.875, bevel: 0.01, face: [0.93, 0.05, 85], parent: drop });
  // The way so far, in dashes.
  const path = shape.curve([[-10.5, -5.4], [-7.6, -3.7], [-5.3, -2.5], [-4.1, -1.95]], 20);
  for (const { at: [x, y], angle } of shape.walk(path, 0.62)) k.slab(shape.rounded(0.36, 0.13, 0.065), { h: 0.05, bevel: 0.015, face: [0.99, 0.004, 90], at: [x, y, 4.2 + (x + 4) * 0.12], rot: [0, 0, angle], cast: false });
  look.key.from = [-0.6, 0.75, 1.1]; look.key.soft = 0.06; look.reach = 14; look.vignette = 0.1; look.sky.power = 0.36;
  view.tilt = 41; view.at = [0.35, 0.35, 2.6]; view.fov = 34; view.zoom = 1.02;
}

/** Czechoslovakia as a ghost over a map at night. Its old place glows, in the shape of the two countries that lie there today. */
export default async function cover(k) {
  const { THREE, view, look, tone, shape, scene } = k;
  const AMBER = [0.82, 0.17, 70], INK = [0.2, 0.09, 285], HOMES = ["CZE", "SVK"];
  scene.background = k.color(tone(0.14, 0.06, 285));

  const earth = await k.world(50, 0.004);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([45, 53]).rotate([-17.2, 0]), { fit: earth.join(HOMES), box: [9.2, 9], at: [1.7, -1.05], clip: [40, 32] });
  const home = map.shape(earth.join(HOMES), 0.02), [x0, y0, x1, y1] = shape.bounds(home), middle = [(x0 + x1) / 2, (y0 + y1) / 2], HIGH = 0.62;

  // The countries around, each in a slightly different violet.
  k.ground(tone(0.17, 0.075, 280));
  const SHADES = [[0.36, 0.13, 290], [0.41, 0.14, 303], [0.38, 0.135, 297]], own = { DEU: 0, POL: 1, AUT: 1, HUN: 0, UKR: 2, ROU: 1, SVN: 2, HRV: 1, SRB: 0, CHE: 2, FRA: 1, NLD: 1, BEL: 0, BLR: 0, LTU: 2 };
  const wall = k.paper(tone(0.3, 0.12, 292));
  [...earth.countries].forEach(([code, object], i) => {
    const land = HOMES.includes(code) ? [] : map.shape(object, 0.03);
    if (land.length) k.slab(land, { h: HIGH, bevel: 0.05, round: 2, inset: 0.025, face: SHADES[own[code] ?? i % 3], side: wall });
  });

  // The empty place, lit from below, and what its light does to the edges around it.
  const box = [middle[0] - 6, middle[1] - 6, middle[0] + 6, middle[1] + 6];
  const shine = k.texture(900, 900, (ctx, w) => {
    ctx.scale(w / 12, w / 12); ctx.translate(6, 6); ctx.scale(1, 0.62);
    const fade = ctx.createRadialGradient(0.2, 0.2, 0, 0.2, 0.2, 5.2);
    for (const [stop, value] of [[0, [0.98, 0.07, 98]], [0.3, [0.93, 0.13, 90]], [0.65, [0.84, 0.165, 74]], [1, [0.74, 0.18, 58]]]) fade.addColorStop(stop, k.css(value));
    ctx.fillStyle = fade; ctx.fillRect(-6, -10, 12, 20);
  });
  for (const code of HOMES) k.slab(map.shape(earth.get(code), 0.02), { z: 0.02, h: 0.05, bevel: 0.01, inset: 0.045, map: new THREE.MeshBasicMaterial({ map: shine }), box, side: k.lamp([0.6, 0.17, 48]) });
  const spill = k.beams((ctx) => { ctx.strokeStyle = k.css([0.72, 0.17, 62]); ctx.lineWidth = 0.5; shape.paint(ctx, home); ctx.stroke(); }, { y: 0, area: [30, 24], res: 40, blur: 0.45, power: 0.75 });
  spill.rotation.set(0, 0, 0); spill.position.z = HIGH + 0.01;

  // The ghost: the same outline, softened, with layers of paper that lag behind.
  const body = shape.move(home, -middle[0], -middle[1]), soft = (grow) => shape.buffer(body, grow, { res: 60, blur: 0.1, smooth: 2, minArea: 0.05 });
  const ghost = k.group({ at: [-0.75, 1.72, 2.9], rot: [0, 0, 5], size: 1.12 }), front = soft(0.1), frame = shape.bounds(front);
  for (const [dx, dy, z, grow, value] of [[0.66, -0.54, -0.5, 0.05, tone(0.5, 0.17, 292)], [0.35, -0.28, -0.25, 0.08, tone(0.68, 0.13, 296)]]) k.slab(shape.move(soft(grow), dx, dy), { z, h: 0.14, bevel: 0.05, round: 3, face: value, parent: ghost });
  const cloth = k.texture(64, 512, (ctx, w, h) => { const fade = ctx.createLinearGradient(0, 0, 0, h); for (const [stop, value] of [[0, [0.99, 0.008, 300]], [0.45, [0.955, 0.028, 300]], [1, [0.82, 0.09, 296]]]) fade.addColorStop(stop, k.css(value)); ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h); });
  k.slab(front, { h: 0.3, bevel: 0.12, round: 5, map: new THREE.MeshLambertMaterial({ map: cloth, emissive: new THREE.Color(0.2, 0.19, 0.24), emissiveMap: cloth }), box: frame, side: k.paper([0.93, 0.035, 300], { emissive: k.color([0.5, 0.1, 295]), emissiveIntensity: 0.25 }), parent: ghost });

  // Its face lies in Bohemia, where there is most room. It looks down to its home.
  const face = k.group({ at: [-2.1, 0.27, 0.3], parent: ghost, size: 1.15 }), stick = (shapes, z, value) => k.slab(shapes, { z, h: 0.05, bevel: 0.015, face: value, parent: face });
  for (const side of [-1, 1]) {
    stick(shape.ellipse(0.3, 0.45, [side * 0.66, 0]), 0, INK);
    stick(shape.ellipse(0.12, 0.135, [side * 0.66 + 0.1, -0.12], 40), 0.05, [1, 0, 0]);
    stick(shape.ellipse(0.24, 0.14, [side * 1.13, -0.52], 48), -0.02, [0.8, 0.13, 355]);
    stick(shape.band(shape.curve([[side * 0.9, 0.62], [side * 0.7, 0.74], [side * 0.44, 0.86]], 8), 0.085), 0, tone(0.42, 0.14, 288));
  }
  stick(shape.ellipse(0.13, 0.15, [0, -0.6], 40), 0, INK);

  k.glow([middle[0], middle[1], 0.7], [13, 8], AMBER, 0.24, { sharp: 2.2, front: true });
  for (const [x, y] of [[-2.2, 0], [2, -1.1]]) { const light = new THREE.PointLight(k.color(AMBER), 10, 0, 1.8); light.position.set(middle[0] + x, middle[1] + y, 1.35); scene.add(light); }
  view.tilt = 24; view.at = [0.25, 0.2, 0.6]; view.fov = 22; view.zoom = 0.95;
  look.key.from = [-0.7, 0.75, 1.1]; look.key.power = 0.62; look.key.tint = [0.95, 0.03, 290]; look.sky.power = 0.32; look.sky.tint = [0.88, 0.07, 285]; look.vignette = 0.26;
}

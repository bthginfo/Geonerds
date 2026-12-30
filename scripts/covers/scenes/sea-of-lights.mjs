/** A clay lamp burns on a map at night: its country and all the neighbours shine, beyond them it is still dark. Below there is room for a title. */
export default async function cover(k) {
  const { THREE, view, look, tone, shape, scene } = k;
  const NIGHT = 288, TILT = 47, AMBER = [0.8, 0.17, 68];
  scene.background = k.color(tone(0.15, 0.055, NIGHT));

  // Zambia and its eight neighbours, those around them, and the rest of the land as one piece.
  const HOME = "ZMB", NEAR = ["AGO", "COD", "TZA", "MWI", "MOZ", "ZWE", "BWA", "NAM"], FAR = ["ZAF", "LSO", "SWZ", "MDG", "BDI", "RWA", "UGA", "KEN", "COG", "GAB"];
  const earth = await k.world(50, 0.02), map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-28, 14]).precision(0.04), { fit: earth.join([HOME, ...NEAR]), box: [10, 10], at: [0, 1.2], clip: [40, 34] });
  const spot = (lon, lat) => map.at(lon, lat), home = spot(27.4, -13.6);
  const LIT = [[15.4, -13.2], [23.4, 0.9], [36.6, -5.6], [38.6, -14.6], [30.6, -19.6], [23.6, -22.6], [17, -21.4]].map(([lon, lat]) => spot(lon, lat));
  const OUT = [[22.6, -31], [46.4, -19.6], [12, -0.6]].map(([lon, lat]) => spot(lon, lat));

  // The sea takes a little of the light along the coast.
  k.ground(tone(0.21, 0.075, NIGHT));
  const coast = map.shape(earth.join([HOME, ...NEAR]), 0.05);
  const water = k.beams((ctx) => { ctx.strokeStyle = k.css([0.6, 0.165, 46]); ctx.lineWidth = 0.9; shape.paint(ctx, coast); ctx.stroke(); }, { y: 0, area: [30, 26], res: 40, blur: 0.8, power: 0.8 });
  water.rotation.set(0, 0, 0); water.position.z = 0.004;

  // The light on the ground: it runs out from the great lamp, and every small lamp adds its own.
  const area = [30, 26], shine = k.texture(area[0] * 80, area[1] * 80, (ctx, w, h) => {
    ctx.setTransform(80, 0, 0, -80, w / 2, h / 2);
    const fade = ctx.createRadialGradient(...home, 0.4, ...home, 6.8);
    for (const [stop, value] of [[0, [0.97, 0.09, 96]], [0.2, [0.92, 0.135, 88]], [0.45, [0.82, 0.165, 72]], [0.75, [0.69, 0.17, 56]], [1, [0.56, 0.155, 44]]]) fade.addColorStop(stop, k.css(value));
    ctx.fillStyle = fade; ctx.fillRect(-area[0] / 2, -area[1] / 2, ...area);
    for (const [x, y] of LIT) { const pool = ctx.createRadialGradient(x, y, 0, x, y, 1.7); pool.addColorStop(0, k.css([0.96, 0.1, 94], 0.95)); pool.addColorStop(0.4, k.css([0.9, 0.14, 84], 0.5)); pool.addColorStop(1, k.css([0.8, 0.16, 70], 0)); ctx.fillStyle = pool; ctx.fillRect(x - 2, y - 2, 4, 4); }
  });
  const box = [-area[0] / 2, -area[1] / 2, area[0] / 2, area[1] / 2];
  const bright = new THREE.MeshLambertMaterial({ map: shine, emissive: new THREE.Color(0.62, 0.62, 0.62), emissiveMap: shine }), wall = k.paper([0.5, 0.15, 42], { emissive: k.color([0.42, 0.14, 40]) });
  const dark = k.paper(tone(0.4, 0.105, NIGHT)), edge = k.paper(tone(0.28, 0.09, NIGHT));
  for (const code of [HOME, ...NEAR]) k.slab(map.shape(earth.get(code), 0.02), { h: code === HOME ? 0.4 : 0.32, bevel: 0.035, inset: 0.035, map: bright, box, side: wall });
  k.slab(map.shape(earth.join([...earth.countries.keys()].filter((code) => ![HOME, ...NEAR, ...FAR].includes(code))), 0.05), { h: 0.24, bevel: 0.04, inset: 0.035, face: dark, side: edge });
  for (const code of FAR) k.slab(map.shape(earth.get(code), 0.05), { h: 0.24, bevel: 0.04, inset: 0.035, face: dark, side: edge });

  /** The bowl: a round foot, a rim drawn out to a spout on the right. `S` is the radius of the rim. */
  const TIP = 1.66, HIGH = 0.84, OPEN = Math.acos(1 / TIP), drop = (angle) => { const a = Math.abs(angle); return a < OPEN ? 1 / Math.cos(OPEN - a) : 1; };
  const line = new THREE.CatmullRomCurve3([[0, 0, 0], [0.4, 0, 0], [0.47, 0.05, 0], [0.64, 0.17, 0.06], [0.84, 0.38, 0.3], [0.96, 0.66, 0.68], [1, 0.94, 0.96], [0.985, 1.03, 1], [0.94, 1.06, 1], [0.885, 1.02, 0.99], [0.85, 0.86, 0.94], [0.74, 0.62, 0.75], [0.45, 0.45, 0.35], [0, 0.42, 0]].map((point) => new THREE.Vector3(...point)), false, "centripetal").getPoints(90);
  function bowl(S, material, parent) {
    const around = 180, points = [], uv = [], index = [], rows = line.length;
    for (let i = 0; i <= around; i++) {
      // More slices at the spout, where the outline turns quickly.
      const turn = (i / around) * 2 - 1, angle = Math.PI * Math.sign(turn) * Math.abs(turn) ** 1.35, reach = drop(angle) - 1, lift = 0.2 * Math.exp(-((angle / 0.42) ** 2));
      line.forEach(({ x, y, z }, j) => { const r = x * (1 + reach * z); points.push(r * Math.cos(angle) * S, r * Math.sin(angle) * S, (y * HIGH + lift * z) * S); uv.push((angle / Math.PI + 1) / 2, j / (rows - 1)); });
    }
    for (let i = 0; i < around; i++) for (let j = 0; j < rows - 1; j++) { const a = i * rows + j, b = a + rows; index.push(a, b, b + 1, a, b + 1, a + 1); }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals();
    // The seam at the back must not show.
    const normal = geometry.attributes.normal, last = around * rows;
    for (let j = 0; j < rows; j++) { const n = new THREE.Vector3().fromBufferAttribute(normal, j).add(new THREE.Vector3().fromBufferAttribute(normal, last + j)).normalize(); normal.setXYZ(j, ...n); normal.setXYZ(last + j, ...n); }
    return k.add(new THREE.Mesh(geometry, material), { parent });
  }
  const outline = (S, share) => [{ outer: Array.from({ length: 200 }, (_, i) => { const angle = ((i / 200) * 2 - 1) * Math.PI, r = S * share * drop(angle); return [r * Math.cos(angle), r * Math.sin(angle)]; }), holes: [] }];

  /** Clay with painted dots and waves; the picture runs around the bowl and from the foot over the rim to the inside. */
  const painted = (base, inside, white, pink) => k.texture(2400, 600, (ctx, w, h) => {
    ctx.fillStyle = k.css(base); ctx.fillRect(0, 0, w, h);
    const at = (share) => h - share * h;
    ctx.fillStyle = k.css(inside); ctx.fillRect(0, 0, w, at(0.65));
    ctx.fillStyle = k.css(white); ctx.fillRect(0, at(0.66), w, h * 0.14);
    const row = (count, y, rx, ry, colour, half) => { ctx.fillStyle = k.css(colour); for (let i = 0; i < count; i++) { ctx.beginPath(); ctx.ellipse(((i + 0.5) / count) * w, at(y), rx, ry, 0, 0, half ? Math.PI : 7); ctx.fill(); } };
    row(32, 0.52, w / 32 * 0.47, h * 0.115, white, true); row(32, 0.52, w / 32 * 0.34, h * 0.08, pink, true);
    row(32, 0.362, 10, 11, white); row(64, 0.3, 6, 7, white);
  });
  const fired = painted([0.54, 0.16, 38], [0.5, 0.15, 40], [0.95, 0.06, 88], [0.6, 0.24, 2]), clay = new THREE.MeshLambertMaterial({ map: fired, emissive: new THREE.Color(0.5, 0.46, 0.42), emissiveMap: fired });
  const cold = new THREE.MeshLambertMaterial({ map: painted([0.46, 0.1, 18], [0.3, 0.08, 330], [0.7, 0.05, 330], [0.5, 0.14, 350]) });
  /** Oil: brightest under the flame. */
  const oil = new THREE.MeshBasicMaterial({ map: k.texture(512, 512, (ctx, w) => { ctx.fillStyle = k.css([0.44, 0.14, 40]); ctx.fillRect(0, 0, w, w); const sheen = ctx.createRadialGradient(w * 0.92, w * 0.5, 0, w * 0.92, w * 0.5, w * 0.8); for (const [stop, value] of [[0, [0.98, 0.07, 95]], [0.2, [0.88, 0.16, 80]], [0.48, [0.68, 0.175, 54]], [1, [0.44, 0.14, 40]]]) sheen.addColorStop(stop, k.css(value)); ctx.fillStyle = sheen; ctx.fillRect(0, 0, w, w); }) });
  const TONGUE = [[0, 1], [0.13, 0.74], [0.235, 0.46], [0.25, 0.24], [0.17, 0.07], [0, 0]];
  const tongue = (size) => { const right = shape.curve(TONGUE.map(([x, y]) => [x * size, y * size]), 12); return [{ outer: [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x + 0.07 * size * Math.sin((y / size) * 4.4) * (y / size), y]), holes: [] }]; };

  function lamp([x, y], S, { lit = true, z = 0.3, turn = 0, flame = 2 } = {}) {
    const holder = k.group({ at: [x, y, z], rot: [0, 0, turn] });
    bowl(S, lit ? clay : cold, holder);
    k.slab(outline(S, 0.85), { z: 0.64 * S, h: 0.02, bevel: 0, ...(lit ? { map: oil, box: [-S, -S * 1.3, TIP * S, S * 1.3] } : { face: k.paper([0.3, 0.08, 330]) }), parent: holder });
    const tip = TIP * S, end = [tip * 0.98, 0, S * 1.27];
    // The wick lies in the oil and leaves it at the spout; its end is burnt.
    k.tube([[S * 0.62, 0, S * 0.56], [S * 0.84, 0, S * 0.655], [S * 1.12, 0, S * 0.8], [tip * 0.93, 0, S * 1.14], [end[0], 0, end[2] - S * 0.05]], S * 0.036, k.paper([0.93, 0.05, 85], lit ? { emissive: k.color([0.62, 0.09, 72]) } : {}), { parent: holder, steps: 30 });
    k.tube([[end[0] - S * 0.004, 0, end[2] - S * 0.06], [...end.slice(0, 2), end[2] + S * 0.05]], S * 0.04, k.paper([0.24, 0.05, 40]), { parent: holder, steps: 8 });
    const angle = (turn * Math.PI) / 180, foot = [x + Math.cos(angle) * end[0], y + Math.sin(angle) * end[0], z + end[2]];
    if (!lit) return foot;
    const size = S * flame, fire = k.group({ at: foot, rot: [TILT, 0, 0] });
    for (const [share, value, power, depth] of [[1, [0.72, 0.195, 50], 1.15, 0], [0.7, [0.88, 0.165, 86], 1.1, 0.05], [0.4, [0.985, 0.04, 96], 1.12, 0.1]]) k.slab(shape.move(tongue(size * share), 0, size * 0.015), { z: depth * S, h: 0.03 * S, bevel: 0.012 * S, face: k.lamp(value, power), parent: fire });
    return foot;
  }

  const wick = lamp([home[0] - 0.7, home[1] - 0.1], 1.85, { z: 0.4, turn: 14, flame: 1.42 });
  for (const at of LIT) { const [x, y, z] = lamp(at, 0.33, { z: 0.32, turn: 14, flame: 2.2 }); k.glow([x, y - 0.3, z + 0.5], 2.6, AMBER, 0.55, { sharp: 2.2, front: true }); }
  for (const at of OUT) lamp(at, 0.33, { lit: false, z: 0.24, turn: 14 });

  const [x, y, z] = wick, fire = [x, y - 0.4, z + 1.2];
  k.glow([x, y + 1.5, z + 0.4], 13, AMBER, 0.42, { sharp: 2.3 });
  k.glow(fire, 5.4, [0.88, 0.15, 78], 0.34, { sharp: 2, front: true });
  const light = new THREE.PointLight(k.color(AMBER), 26, 0, 1.7); light.position.set(x - 0.2, y - 0.1, z + 1.5); scene.add(light);

  view.at = [-0.95, 0.96, 0.6]; view.tilt = TILT; view.fov = 22;
  look.key.from = [-0.7, 0.6, 1]; look.key.power = 0.4; look.key.tint = [0.9, 0.05, 280]; look.sky.power = 0.3; look.sky.tint = [0.85, 0.07, 285]; look.reach = 13; look.vignette = 0.3;
}

/**
 * The Earth wears the wreath of the game as a ring: one flower for every hour.
 * The sun stands on it like the hand of a clock; where it is day the flowers
 * are open, and the five of the short night are still buds.
 */
export default async function cover(k) {
  const { THREE, view, look, shape, random } = k;
  const RAD = Math.PI / 180, V = (...p) => new THREE.Vector3(...p), UP = V(0, 0, 1);
  const middle = [0.45, 0.98, 0], R = 5.15, NOON = -84, HOURS = 24;
  const lay = new THREE.Quaternion().setFromAxisAngle(UP, -12 * RAD).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -60 * RAD));
  const across = V(1, 0, 0).applyQuaternion(lay), along = V(0, 1, 0).applyQuaternion(lay);
  /** A place on the ring, clockwise from its far side: where it is, which way it runs, and which side of it we see. */
  const ring = (degrees) => {
    const s = Math.sin(degrees * RAD), c = Math.cos(degrees * RAD);
    const run = across.clone().multiplyScalar(c).addScaledVector(along, -s);
    const face = UP.clone().addScaledVector(run, -UP.dot(run)).normalize();
    return { at: V(...middle).addScaledVector(across, s * R).addScaledVector(along, c * R), run, face, side: V().crossVectors(run, face) };
  };
  const awake = (degrees) => { const far = Math.abs(((degrees - NOON + 540) % 360) - 180); return far < 139; };

  // Card parts, cut once and used many times.
  const shelf = new THREE.Group();
  const cut = (outer, h, bend = () => 0) => {
    const { geometry } = k.slab([{ outer, holes: [] }], { h, bevel: h * 0.42, parent: shelf }), p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + bend(p.getX(i), p.getY(i)));
    geometry.computeVertexNormals();
    return geometry;
  };
  /** A petal from its foot at the origin to its tip at y = long; `shape` gives its half width along the way. */
  const petal = (long, width, h, curl, cup = 0.5, tip = []) => {
    const steps = 12, right = Array.from({ length: steps }, (_, i) => { const t = i / steps; return [width(t), t * long]; });
    return cut([...right, ...(tip.length ? tip : [[0, long]]), ...right.map(([x, y]) => [-x, y]).reverse()], h, (x, y) => curl * (y / long) ** 2 + cup * x * x);
  };
  const round = (wide, power = 0.75) => (t) => wide * Math.max(0.12, Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06) ** 0.85) ** power);

  const PARTS = {
    daisy: petal(0.86, round(0.115, 0.5), 0.03, 0.05),
    cornflower: petal(0.8, (t) => 0.035 + 0.27 * t ** 2.2, 0.03, 0.1, 0.6, [[0.27, 0.8], [0.17, 0.74], [0.13, 0.9], [0.05, 0.8], [0, 0.96], [-0.05, 0.8], [-0.13, 0.9], [-0.17, 0.74], [-0.27, 0.8]]),
    thread: petal(0.4, (t) => 0.035 * (1.2 - t), 0.03, 0.12),
    buttercup: petal(0.66, round(0.36, 0.62), 0.035, 0.12, 0.75),
    cranesbill: petal(0.72, round(0.31, 0.7), 0.03, 0.03, 0.4),
    bellflower: petal(0.82, (t) => 0.27 * Math.max(0.12, Math.sin(Math.PI * (0.18 + t * 0.8)) ** 0.8) * (1 - t * 0.25), 0.03, 0.02, 0.5),
    sepal: petal(0.5, round(0.13, 0.9), 0.03, 0.2),
  };
  const PAPER = new Map(), paper = (value) => { const key = value.join(); if (!PAPER.has(key)) PAPER.set(key, k.paper(value)); return PAPER.get(key); };
  const mesh = (geometry, material, parent, place = {}) => k.add(new THREE.Mesh(geometry, material.isMaterial ? material : paper(material)), { parent, ...place });
  /** `count` petals around the middle, each lifted by `lift` degrees. */
  const whorl = (parent, geometry, count, colours, { lift = 12, z = 0, from = 0, size = 1 } = {}) => {
    for (let i = 0; i < count; i++) {
      const arm = k.group({ parent, at: [0, 0, z + (i % 2) * 0.012], rot: [0, 0, from + (i * 360) / count + random.range(-2, 2)] });
      mesh(geometry, colours[i % colours.length], arm, { rot: [lift + random.range(-3, 3), 0, 0], size: size * random.range(0.95, 1.04) });
    }
  };
  const seeds = (parent, count, radius, size, value, z) => { for (let i = 0; i < count; i++) { const away = radius * Math.sqrt((i + 0.5) / count), a = i * 2.399963; k.ball(size, paper(value), { parent, at: [Math.cos(a) * away, Math.sin(a) * away, z - away * away * 0.6] }); } };

  const gloss = k.shiny([0.9, 0.175, 96], { rough: 0.3, coat: 0.7, reflect: 0.5 });
  const FLOWERS = {
    daisy(f) { whorl(f, PARTS.daisy, 13, [[0.93, 0.012, 260]], { lift: 7 }); whorl(f, PARTS.daisy, 13, [[0.99, 0.004, 90]], { lift: 15, z: 0.05, from: 14, size: 0.97 }); k.ball(0.27, [0.85, 0.175, 88], { parent: f, at: [0, 0, 0.1], size: [1, 1, 0.62] }); seeds(f, 22, 0.21, 0.032, [0.76, 0.17, 72], 0.27); },
    cornflower(f) { whorl(f, PARTS.cornflower, 9, [[0.55, 0.22, 263], [0.61, 0.2, 262]], { lift: 20 }); whorl(f, PARTS.cornflower, 6, [[0.5, 0.23, 266]], { lift: 40, z: 0.06, from: 20, size: 0.66 }); whorl(f, PARTS.thread, 12, [[0.45, 0.2, 300], [0.55, 0.2, 300]], { lift: 52, z: 0.08 }); k.ball(0.13, [0.36, 0.16, 296], { parent: f, at: [0, 0, 0.16] }); },
    buttercup(f) { whorl(f, PARTS.buttercup, 5, [gloss], { lift: 17 }); k.ball(0.13, [0.74, 0.16, 118], { parent: f, at: [0, 0, 0.12] }); for (let i = 0; i < 12; i++) { const a = i * 30 * RAD; k.ball(0.045, [0.8, 0.17, 78], { parent: f, at: [Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.17] }); } },
    clover(f) {
      k.ball(0.42, [0.6, 0.19, 352], { parent: f, at: [0, 0, 0.12] });
      for (let i = 0; i < 74; i++) {
        const up = 1 - (1.25 * (i + 0.5)) / 74, a = i * 2.399963, flat = Math.sqrt(1 - up * up), n = V(Math.cos(a) * flat, Math.sin(a) * flat, up);
        const bit = k.ball(0.075, i % 3 ? [0.7, 0.19, 352] : [0.8, 0.13, 350], { parent: f, at: n.clone().multiplyScalar(0.46).add(V(0, 0, 0.12)).toArray(), size: [1, 1, 2] });
        bit.quaternion.setFromUnitVectors(UP, n.lerp(UP, 0.25).normalize());
      }
    },
    cranesbill(f) { whorl(f, PARTS.cranesbill, 5, [[0.63, 0.19, 304]], { lift: 13 }); k.slab(shape.star(5, 0.34, 0.13), { h: 0.03, bevel: 0.01, face: [0.93, 0.04, 310], parent: f, at: [0, 0, 0.07] }); k.ball(0.1, [0.88, 0.14, 96], { parent: f, at: [0, 0, 0.12] }); },
    bellflower(f) { whorl(f, PARTS.bellflower, 5, [[0.64, 0.17, 280]], { lift: 16 }); k.ball(0.1, [0.95, 0.05, 100], { parent: f, at: [0, 0, 0.12] }); },
  };
  const bud = (f, tip) => { k.ball(0.24, [0.66, 0.08, 190], { parent: f, at: [0, 0, 0.14], size: [1, 1, 1.35] }); k.ball(0.15, tip, { parent: f, at: [0, 0, 0.38], size: [1, 1, 1.2] }); whorl(f, PARTS.sepal, 5, [[0.6, 0.075, 200]], { lift: 48, z: 0 }); };

  /** Puts a thing on the ring: `lean` is where around the garland it sits, `out` how far it stands off. */
  const seat = (degrees, lean, out) => { const place = ring(degrees), n = place.face.clone().multiplyScalar(Math.cos(lean * RAD)).addScaledVector(place.side, Math.sin(lean * RAD)); return { ...place, n, spot: place.at.clone().addScaledVector(n, out) }; };

  // One flower for every hour, and white umbels between them. The site writes the name over the lower left: there the flowers are dark.
  const order = ["daisy", "cornflower", "buttercup", "cranesbill", "daisy", "clover", "buttercup", "bellflower", "cornflower", "daisy", "clover", "buttercup"], sizes = { daisy: 0.92, cornflower: 0.9, buttercup: 0.98, clover: 1, cranesbill: 0.92, bellflower: 0.92 };
  const blooms = [];
  for (let hour = 1; hour < HOURS; hour++) {
    const degrees = NOON + (hour * 360) / HOURS, { n, spot } = seat(degrees, (hour % 2 ? 1 : -1) * random.range(4, 16), 1), open = awake(degrees);
    const flower = k.group({ at: spot.toArray(), size: open ? sizes[order[hour % order.length]] : 1.25 });
    const facing = n.clone().multiplyScalar(0.75).add(V(random.range(-0.16, 0.16), random.range(-0.12, 0.2), 0.75)).normalize();
    k.upright(flower, facing.toArray(), random.range(0, 360));
    blooms.push({ spot, facing, r: open ? 0.84 : 0.4 });
    if (open) FLOWERS[order[hour % order.length]](flower); else bud(flower, hour % 2 ? [0.74, 0.13, 300] : [0.76, 0.11, 262]);
  }
  for (let hour = 0; hour < HOURS; hour++) for (const lean of [-74, 70]) {
    const degrees = NOON + ((hour + 0.5 + random.range(-0.15, 0.15)) * 360) / HOURS;
    if (!awake(degrees) || (hour < 21 && hour > (lean > 0 ? 14 : 17))) continue;
    const { n, spot } = seat(degrees, lean, 0.86), umbel = k.group({ at: spot.toArray(), size: 0.8 });
    k.upright(umbel, n.clone().add(V(0, 0.1, 0.5)).toArray());
    for (let i = 0; i < 15; i++) { const away = 0.38 * Math.sqrt((i + 0.5) / 15), a = i * 2.399963; k.ball(0.085, paper([0.985, 0.012, 110]), { parent: umbel, at: [Math.cos(a) * away, Math.sin(a) * away, 0.1 - away * away * 0.7] }); }
  }

  // The garland: a stem and some three hundred folded birch leaves, green by day, blue in the dusk.
  for (const [from, to, value] of [[NOON - 139, NOON + 139, [0.42, 0.1, 145]], [NOON + 139, NOON + 221, [0.44, 0.065, 225]]]) k.tube(Array.from({ length: 40 }, (_, i) => ring(from + ((to - from) * i) / 39).at.toArray()), 0.36, value);
  const teeth = 9, edge = Array.from({ length: teeth * 2 + 1 }, (_, i) => { const t = i / (teeth * 2); return [Math.max(0.004, 0.4 * Math.sin(Math.PI * t ** 0.62) ** 0.85 * (1 - 0.12 * t) * (i % 2 ? 1 : 0.9)), t]; });
  const rib = Array.from({ length: 9 }, (_, i) => [0, 1 - i / 9]).slice(1), half = (side) => cut([...edge, ...rib].map(([x, y]) => [x * side, y]), 0.022, (x, y) => Math.abs(x) * 0.42 - 0.16 * y * y);
  const clear = (point) => blooms.every(({ spot, facing, r }) => { const off = point.clone().sub(spot), above = off.dot(facing); return above < -0.1 || off.addScaledVector(facing, -above).length() > r; });
  const spots = [];
  for (let i = 0; i < 60; i++) for (const lean of [-104, -70, -34, 34, 70, 104]) spots.push([(i + random.range(-0.4, 0.4)) * 6, lean + random.range(-12, 12)]);
  for (const side of [-1, 1]) {
    const leaves = new THREE.InstancedMesh(half(side), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), spots.length), tone = k.dice("leaves"), turn = k.dice("lean");
    spots.forEach(([degrees, lean], i) => {
      const inner = Math.abs(lean) < 50, { n, run, spot } = seat(degrees, lean, inner ? 0.28 : 0.4), aside = V().crossVectors(run, n), long = 1.3 + turn() * 0.4, veer = 24 + turn() * 34;
      // A leaf that would pierce a flower turns aside; if that does not help it is left out.
      for (const more of [0, 22, 44, -22, 66]) {
        const angle = Math.sign(lean) * (veer + more) * RAD, y = run.clone().multiplyScalar(Math.cos(angle)).addScaledVector(aside, -Math.sin(angle)).addScaledVector(n, inner ? -0.04 : 0.16).normalize(), x = V().crossVectors(y, n).normalize();
        const free = [0.45, 0.75, 1].every((t) => [-0.2, 0, 0.2].every((off) => clear(spot.clone().addScaledVector(y, t * long).addScaledVector(x, off * long).addScaledVector(n, 0.05 * long))));
        leaves.setMatrixAt(i, new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)).scale(free ? V(long, long, long) : V(0, 0, 0)).setPosition(spot));
        if (free) break;
      }
      leaves.setColorAt(i, k.color(awake(degrees) ? tone.pick([[0.66, 0.165, 138], [0.58, 0.155, 143], [0.74, 0.17, 128], [0.62, 0.155, 147]]) : tone.pick([[0.6, 0.075, 218], [0.52, 0.08, 232], [0.67, 0.07, 208]])));
    });
    k.add(leaves);
  }

  // The Earth in the middle: Europe, Africa and Arabia under the sun.
  await k.globe({ r: 3.05, at: middle, rotate: [-37, -25, 5], detail: 50, smooth: 0.03, sea: [0.6, 0.135, 238], land: [0.7, 0.15, 131], lift: 0.014 });

  // The paper sun.
  const { spot } = seat(NOON, 0, 0.7), sun = k.group({ at: spot.clone().add(V(0, -0.02, 2)).toArray(), size: 0.98 });
  k.slab(shape.star(16, 1.74, 1.0), { h: 0.07, bevel: 0.02, face: [0.7, 0.19, 48], parent: sun, rot: [0, 0, 11.25] });
  k.slab(shape.star(16, 1.55, 0.96), { z: 0.09, h: 0.07, bevel: 0.02, face: [0.8, 0.18, 70], parent: sun });
  k.slab(shape.ellipse(1.02), { z: 0.17, h: 0.16, bevel: 0.06, round: 3, face: k.paper([0.95, 0.125, 99], { emissive: k.color([0.95, 0.125, 99]), emissiveIntensity: 0.12 }), parent: sun });

  // Golden paper with rays that start at the sun.
  const depth = -10, away = 5 / Math.tan(12 * RAD), far = (away - depth) / (away - spot.z), centre = [spot.x * far, spot.y * far];
  // The paper glows a little by itself, so that the shadow on it stays golden.
  const gold = (value) => k.paper(value, { emissive: k.color(value), emissiveIntensity: 0.3 });
  k.ground(gold([0.8, 0.165, 86]), { z: depth });
  for (let i = 0; i < 18; i++) k.slab(shape.sector(30, 1, i * 20, i * 20 + 10, centre), { z: depth, h: 0.12, bevel: 0.02, face: gold([0.845, 0.165, 91]) });
  k.glow([spot.x, spot.y, spot.z - 1], 9, [0.97, 0.1, 95], 0.32);

  view.fov = 24; view.at = [0, 0, 0];
  look.key.from = [-0.66, 0.78, 1]; look.key.power = 0.76; look.key.soft = 0.08; look.sky.power = 0.32; look.sky.tint = [0.97, 0.025, 95]; look.reach = 12; look.vignette = 0.18;
}

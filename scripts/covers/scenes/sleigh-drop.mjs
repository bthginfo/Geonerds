/** Christmas Eve above snowy Europe: the sleigh is just past, the present is on its way to the ring. */
export default async function cover(k) {
  const { view, look, tone, shape, random, accent, THREE } = k;
  const { SLEIGH_SVG, SLEIGH_WIDTH, SLEIGH_HEIGHT } = await import("/src/games/sleigh-drop/sleigh-art.ts");
  k.scene.background = k.color(tone(0.3, 0.075, 245));
  // Sky: layers of blue paper, moon and stars.
  k.beams((ctx) => { const sky = ctx.createRadialGradient(-5.4, 3.4, 0.5, -5.4, 3.4, 11); sky.addColorStop(0, k.css(tone(0.62, 0.11, 225), 0.8)); sky.addColorStop(1, k.css(tone(0.3, 0.09, 240), 0)); ctx.fillStyle = sky; ctx.fillRect(-13, -9, 26, 18); }, { y: 0, at: [0, 0], area: [26, 18] }).rotation.set(0, 0, 0);
  k.slab(shape.combine([["add", shape.ellipse(1.15, 1.15, [-6.1, 3.15])], ["cut", shape.ellipse(1.0, 1.0, [-5.62, 3.5])]], { res: 90 }), { z: -3, h: 0.1, bevel: 0.03, face: k.lamp([0.97, 0.06, 92], 1.05) });
  k.glow([-6.1, 3.1, -3.2], 6.5, [0.85, 0.08, 95], 0.24);
  for (let i = 0; i < 90; i++) k.glow([random.range(-8.6, 8.6), random.range(-1.4, 5.2), -4], random.range(0.09, 0.26), [0.97, 0.03, 220], random.range(0.35, 1), { sharp: 1.5 });
  // The globe in snow.
  const R = 10.5, middle = [0.8, -11.6, 0], rotate = [-10, 5, 3];
  const globe = await k.globe({ r: R, rotate, whole: false, sea: tone(0.36, 0.085, 232), land: (code) => (code === "DEU" ? accent.coral : [0.955, 0.02, 225]), lift: (code) => (code === "DEU" ? 0.013 : 0.008), detail: 50, smooth: 0.02, at: middle });
  const on = (lon, lat, height) => globe.userData.over(lon, lat, height).map((value, axis) => value + middle[axis]);
  const { countries } = await k.json("/src/data/country-cities.json");
  for (const cities of Object.values(countries)) for (const { lo, la, p } of cities) if (la > 34 && la < 71 && lo > -12 && lo < 45 && p > 3e5) k.glow(on(lo, la, 0.2), 0.16 + p ** 0.25 * 0.0042, [0.85, 0.14, 72], 0.55, { sharp: 1.8, front: true });
  // The target.
  const spot = on(10.4, 51.0, 0.22), normal = new THREE.Vector3(...spot).sub(new THREE.Vector3(...middle)).normalize().toArray(), target = k.group({ at: spot });
  k.upright(target, normal);
  k.slab(shape.annulus(1.5, 1.2), { h: 0.1, bevel: 0.03, face: k.lamp([0.7, 0.22, 24], 1.15), parent: target }); k.slab(shape.annulus(0.78, 0.5), { h: 0.1, bevel: 0.03, face: k.lamp([0.985, 0.01, 90], 1.0), parent: target });
  k.glow(spot, 4.6, [0.7, 0.2, 28], 0.34, { front: true });
  // The sleigh, cut out of card.
  const picture = await k.image(`data:image/svg+xml,${encodeURIComponent(SLEIGH_SVG.replace('width="500" height="184"', 'width="2000" height="736"'))}`), wide = 9.9, high = (wide * SLEIGH_HEIGHT) / SLEIGH_WIDTH, box = [-wide / 2, -high / 2, wide / 2, high / 2];
  const stamp = (ctx, dx = 0, dy = 0) => { ctx.save(); ctx.translate(dx, dy); ctx.scale(1, -1); ctx.drawImage(picture, -wide / 2, -high / 2, wide, high); ctx.restore(); };
  const rim = shape.trace([box[0] - 0.3, box[1] - 0.3, box[2] + 0.3, box[3] + 0.3], (ctx) => { for (let i = 0; i < 24; i++) stamp(ctx, 0.085 * Math.cos((i / 24) * Math.PI * 2), 0.085 * Math.sin((i / 24) * Math.PI * 2)); }, { res: 90, minArea: 0.03 });
  const sleigh = k.group({ at: [-0.35, 2.15, 1.4], rot: [0, 0, -7] });
  k.slab(rim, { h: 0.12, bevel: 0.03, face: [0.985, 0.006, 90], parent: sleigh });
  k.add(new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshLambertMaterial({ map: k.texture(2000, 736, (ctx, w, h) => ctx.drawImage(picture, 0, 0, w, h)), transparent: true, depthWrite: false })), { at: [0, 0, 0.125], parent: sleigh, cast: false });
  for (let i = 0; i < 46; i++) { const t = random(), x = 4.4 + t * 4.6; k.glow([x, 0.75 - t * 0.55 + random.range(-0.3, 0.3) * (0.4 + t), 1.4], random.range(0.1, 0.34) * (1.2 - t * 0.6), [0.92, 0.12, 86], 0.9 - t * 0.6, { sharp: 1.6, front: true }); }
  // The present.
  const falling = k.group({ at: [1.75, -1.1, 2.6], rot: [-56, 0, -15], size: 1.02 }), gift = k.group({ parent: falling, rot: [0, 0, 33] }), cube = (w, d, h, face, z = 0) => k.slab(shape.rounded(w, d, 0.06), { z, h, bevel: 0.04, face, parent: gift });
  cube(1.3, 1.3, 1.05, accent.red, -0.6); cube(1.42, 1.42, 0.32, accent.red, 0.42); cube(0.32, 1.46, 1.4, accent.sun, -0.62); cube(1.46, 0.32, 1.4, accent.sun, -0.62);
  for (const side of [-1, 1]) k.tube([[0, 0, 0.8], [side * 0.36, side * 0.1, 1.2], [side * 0.78, side * 0.05, 1.22], [side * 0.72, -side * 0.08, 0.92], [0, 0, 0.8]], 0.1, accent.sun, { parent: gift, steps: 60 });
  k.ball(0.17, accent.sun, { at: [0, 0, 0.88], parent: gift });
  look.key.from = [-0.7, 0.75, 1.0]; look.key.power = 0.72; look.key.tint = [0.94, 0.045, 235]; look.sky.power = 0.3; look.key.soft = 0.07; look.reach = 12; look.vignette = 0.22;
  view.at = [0, 0, 0]; view.fov = 22;
}

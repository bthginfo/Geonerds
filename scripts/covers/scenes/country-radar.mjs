/** A radar scope over the Indian Ocean: the beam sweeps, the needle points at the hidden country. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  k.ground(tone(0.27, 0.06));
  const middle = [73, 8], reach = 6.3, scope = k.group({ rot: [0, 0, 0] });
  // Housing: a thick ring with a notch every ten degrees.
  k.slab(shape.annulus(7.35, reach), { h: 1.0, bevel: 0.16, round: 5, face: tone(0.42, 0.075), parent: scope });
  k.slab(shape.annulus(7.0, 6.62), { z: 1.0, h: 0.05, bevel: 0.02, face: tone(0.33, 0.065), parent: scope });
  for (let i = 0; i < 36; i++) { const a = (i * Math.PI) / 18, long = i % 9 === 0; k.slab(shape.rounded(long ? 0.2 : 0.09, long ? 0.62 : 0.34, 0.04), { z: 1.03, h: 0.06, bevel: 0.015, face: long ? accent.sun : tone(0.9, 0.04), at: [Math.sin(a) * 6.81, Math.cos(a) * 6.81, 0], rot: [0, 0, -i * 10], parent: scope }); }
  k.slab(shape.ellipse(reach + 0.05), { h: 0.06, bevel: 0, face: tone(0.38, 0.085), parent: scope });
  const earth = await k.world(110), equal = k.geo.geoAzimuthalEquidistant().rotate([-middle[0], -middle[1]]).clipAngle(76);
  const map = k.chart(equal, { fit: { type: "Polygon", coordinates: [k.geo.geoCircle().center(middle).radius(74)().coordinates[0]] }, box: [reach * 2, reach * 2], clip: null });
  const inside = shape.ellipse(reach - 0.03, reach - 0.03), target = "MDG";
  const land = shape.combine([["add", map.shape(earth.land(), 0.004)], ["cut", shape.buffer(map.shape(earth.get(target)), 0.05, { res: 60 })], ["keep", inside]], { box: [-reach, -reach, reach, reach], res: 70, smooth: 0 });
  k.slab(land, { z: 0.06, h: 0.14, bevel: 0.025, face: tone(0.6, 0.105), parent: scope });
  for (const radius of [1.6, 3.15, 4.7]) k.slab(shape.annulus(radius + 0.025, radius - 0.025, [0, 0], 160), { z: 0.2, h: 0.03, bevel: 0, face: tone(0.8, 0.1), parent: scope });
  const hidden = map.shape(earth.get(target)), [x0, y0, x1, y1] = shape.bounds(hidden), goal = [(x0 + x1) / 2, (y0 + y1) / 2], bearing = (Math.atan2(goal[0], goal[1]) * 180) / Math.PI;
  k.slab(hidden, { z: 0.06, h: 0.34, bevel: 0.04, face: k.lamp(accent.sun, 1.1), parent: scope });
  k.glow([goal[0], goal[1], 0.6], 4.6, accent.sun, 0.5, { parent: scope, front: true });
  // The beam: a fan of light that fades out behind its edge.
  const beam = k.texture(1024, 1024, (ctx) => {
    ctx.translate(512, 512);
    const fade = ctx.createConicGradient(((bearing + 12 - 90) * Math.PI) / 180, 0, 0);
    for (const [stop, alpha] of [[0, 0], [0.66, 0], [0.8, 0.1], [0.92, 0.36], [0.999, 0.85], [1, 0]]) fade.addColorStop(stop, k.css([0.82, 0.15, 178], alpha));
    ctx.fillStyle = fade; ctx.beginPath(); ctx.arc(0, 0, 511, 0, 7); ctx.fill();
  });
  const fan = k.add(new THREE.Mesh(new THREE.PlaneGeometry(reach * 2, reach * 2), k.lamp([1, 0, 0], 1, { map: beam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), { at: [0, 0, 0.26], parent: scope, cast: false, receive: false });
  fan.renderOrder = 3;
  // The needle.
  const needle = k.group({ parent: scope, rot: [0, 0, -bearing], at: [0, 0, 0.62] }), long = 3.05;
  k.slab([{ outer: [[0, long], [0.78, long - 1.5], [0.27, long - 1.22], [0.27, -0.9], [-0.27, -0.9], [-0.27, long - 1.22], [-0.78, long - 1.5]], holes: [] }], { h: 0.22, bevel: 0.05, round: 3, face: accent.coral, parent: needle });
  k.lathe([[0, 0], [0.62, 0], [0.62, 0.2], [0.5, 0.36], [0, 0.4]], k.shiny([0.95, 0.01, 200], { rough: 0.3, coat: 0.5, reflect: 0.6 }), { parent: scope, at: [0, 0, 0.75] });
  view.tilt = 34; view.at = [-0.35, -0.55, 0]; view.zoom = 1.08; look.vignette = 0.32; look.key.soft = 0.09;
}

/** Hungary and its seven neighbours, pulled apart and held together by the links of a chain. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.45, 0.09));
  const earth = await k.world(10, 0.0012), pull = 0.62;
  const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-19.4, -47.15]), { fit: earth.get("HUN"), box: [6.9, 4.9], clip: [44, 34] });
  const ring = { SVK: [accent.sun, 0.45], UKR: [[0.8, 0.17, 132], 0.5], ROU: [[0.66, 0.17, 285], 0.4], SRB: [accent.pink, 0.45], HRV: [[0.66, 0.205, 26], 0.55], SVN: [[0.9, 0.09, 80], 0.5], AUT: [[0.76, 0.165, 52], 0.5] };
  const gold = k.shiny([0.9, 0.16, 90], { metal: 0.65, rough: 0.24, coat: 0.5, emissive: k.color([0.76, 0.165, 72]), emissiveIntensity: 0.28 });
  k.slab(map.shape(earth.get("HUN")), { h: 0.66, bevel: 0.08, round: 3, face: accent.paper });
  for (const [code, [face, where]] of Object.entries(ring)) {
    const line = map.line(earth.border("HUN", code)).sort((a, b) => b.length - a.length)[0], spots = shape.walk(line, 0.04), middle = spots[Math.round((spots.length - 1) * where)].at;
    const length = Math.hypot(...middle), out = middle.map((value) => value / length), angle = (Math.atan2(out[1], out[0]) * 180) / Math.PI;
    k.slab(shape.move(map.shape(earth.get(code), 0.02), out[0] * pull, out[1] * pull), { h: 0.5, bevel: 0.07, round: 3, face });
    const link = k.group({ at: [middle[0] + (out[0] * pull) / 2, middle[1] + (out[1] * pull) / 2, 0.86], rot: [0, 0, angle] }), half = 0.7, r = 0.32;
    const oval = [...Array.from({ length: 13 }, (_, i) => { const a = (-90 + i * 15) * (Math.PI / 180); return [half + r * Math.cos(a), r * Math.sin(a), 0]; }), ...Array.from({ length: 13 }, (_, i) => { const a = (90 + i * 15) * (Math.PI / 180); return [-half + r * Math.cos(a), r * Math.sin(a), 0]; })];
    k.tube(oval, 0.125, gold, { closed: true, parent: link });
    for (const side of [-1, 1]) k.rod(0.16, 0.5, side < 0 ? accent.paper : face, { parent: link, at: [side * half, 0, -0.36] });
  }
  view.tilt = 27; view.turn = 6; view.at = [0.1, 0.1, 0.3]; view.zoom = 1.02; look.key.soft = 0.085;
}

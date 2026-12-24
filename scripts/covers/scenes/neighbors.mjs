/** A country in the dark, light only through the question mark: who is it? */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.5, 0.17), { size: [900, 900] });
  const earth = await k.world(50), map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([18.8, -64.9]), { fit: earth.get("ISL"), box: [10.2, 7.4], at: [0, 3.05], clip: null });
  const body = shape.largest(map.shape(earth.get("ISL"))), mark = shape.move(k.letters("?", { size: 3.7 }), 0.25, 3.0);
  // The bright disc behind it.
  k.stand(shape.ellipse(5.6, 5.6, [0, 3]), { at: [0, 3.4, 0], h: 0.2, bevel: 0.03, face: k.lamp([0.87, 0.14, 84], 1.02) });
  k.stand(shape.ellipse(7.1, 7.1, [0, 3]), { at: [0, 4, 0], h: 0.2, bevel: 0.03, face: k.lamp(tone(0.66, 0.2, 335), 0.95) });
  k.stand(shape.combine([["add", body], ["cut", mark]], { res: 90, smooth: 1 }), { at: [0, 0, 0], h: 0.34, bevel: 0.05, face: tone(0.24, 0.1), side: tone(0.42, 0.17) });
  k.scene.background = k.color(tone(0.4, 0.16));
  view.tilt = 74; view.at = [0, 0, 2.75]; view.fov = 26; view.zoom = 1.02;
  look.key.from = [-0.3, 1, 1.02]; look.key.power = 0.95; look.key.soft = 0.03; look.key.tint = [0.95, 0.07, 85]; look.sky.power = 0.42; look.sky.axis = [0, -0.45, 1]; look.reach = 12;
  // What the clues are about: language, money, people.
  const bubble = shape.combine([["add", shape.rounded(2.1, 1.35, 0.42, [0, 1.25])], ["add", [{ outer: [[-0.55, 0.75], [0.15, 0.75], [-0.62, 0.05]], holes: [] }]]], { res: 90 });
  const talk = k.stand(bubble, { at: [-5.35, -1.6, 0], turn: 14, h: 0.32, bevel: 0.07, round: 3, face: k.paper(accent.paper, { emissive: k.color(tone(0.93, 0.03)), emissiveIntensity: 0.7 }) });
  for (const x of [-0.52, 0, 0.52]) k.slab(shape.ellipse(0.15, 0.15, [x, 1.25], 32), { z: 0.32, h: 0.05, bevel: 0.015, face: tone(0.45, 0.2), parent: talk });
  const gold = k.shiny([0.88, 0.16, 88], { metal: 0.6, rough: 0.26, coat: 0.4, emissive: k.color([0.76, 0.165, 72]), emissiveIntensity: 0.34 });
  for (let i = 0; i < 4; i++) k.slab(shape.ellipse(0.78), { z: i * 0.24, h: 0.22, bevel: 0.05, round: 3, face: gold, at: [5.0 + [0, 0.08, -0.05, 0.04][i], -1.3 + [0, -0.05, 0.05, 0][i], 0] });
  const coin = k.stand(shape.ellipse(0.82, 0.82, [0, 0.82]), { at: [6.35, -2.2, 0], turn: -24, lean: 8, h: 0.22, bevel: 0.05, round: 3, face: gold });
  k.slab(shape.star(5, 0.46, 0.2, [0, 0.8]), { z: 0.22, h: 0.05, bevel: 0.02, face: gold, parent: coin });
}

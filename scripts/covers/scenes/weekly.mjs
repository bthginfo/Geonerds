/** The cup of the week: a golden bowl that holds the Earth, and one lamp for each of the seven days. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  k.scene.background = k.color(tone(0.46, 0.19, 288));
  k.ground(tone(0.4, 0.17, 286));
  // Rays and rings of paper behind the cup.
  const rays = []; for (let i = 0; i < 18; i++) { const a = (i * 20 * Math.PI) / 180, b = a + (10 * Math.PI) / 180; rays.push({ outer: [[0, 4.2], [22 * Math.cos(a), 4.2 + 22 * Math.sin(a)], [22 * Math.cos(b), 4.2 + 22 * Math.sin(b)]], holes: [] }); }
  k.stand(shape.rounded(60, 60, 1), { at: [0, 7, 0], h: 0.1, bevel: 0, face: tone(0.5, 0.2, 290) });
  k.stand(rays, { at: [0, 6.8, 0], h: 0.08, bevel: 0.02, face: tone(0.57, 0.2, 296) });
  k.stand(shape.ellipse(4.7, 4.7, [0, 4.2], 160), { at: [0, 6.2, 0], h: 0.14, bevel: 0.04, face: tone(0.68, 0.17, 306) });
  k.stand(shape.ellipse(3.75, 3.75, [0, 4.2], 160), { at: [0, 5.7, 0], h: 0.14, bevel: 0.04, face: tone(0.78, 0.13, 315) });
  const gold = k.shiny([0.9, 0.165, 92], { metal: 0.6, rough: 0.24, reflect: 1.1, coat: 0.7, emissive: k.color([0.76, 0.165, 72]), emissiveIntensity: 0.36 }), deep = k.shiny([0.86, 0.165, 82], { metal: 0.6, rough: 0.26, reflect: 1.0, coat: 0.5, emissive: k.color([0.7, 0.17, 62]), emissiveIntensity: 0.32 });
  const cup = k.group({ at: [0, 0, 0.0] });
  // Base, stem, bowl.
  k.slab(shape.rounded(3.7, 3.0, 0.24), { h: 0.85, bevel: 0.09, round: 3, face: tone(0.24, 0.09, 286), parent: cup });
  k.slab(shape.rounded(1.9, 0.5, 0.07), { h: 0.05, bevel: 0.015, face: gold, parent: k.group({ parent: cup, at: [0, -1.5, 0.43], rot: [90, 0, 0] }) });
  k.lathe([[0, 0.85], [1.32, 0.85], [1.34, 0.98], [1.2, 1.1], [0.72, 1.24], [0.42, 1.5], [0.32, 1.86], [0.42, 2.02], [0.56, 2.1], [0.42, 2.2], [0.36, 2.36], [0.62, 2.62], [1.25, 2.9], [1.86, 3.36], [2.22, 3.95], [2.38, 4.55], [2.5, 4.72], [2.5, 4.86], [2.3, 4.88], [2.16, 4.6], [1.9, 3.9]], gold, { parent: cup, sides: 140 });
  for (const side of [-1, 1]) k.tube([[side * 2.24, 0, 4.4], [side * 2.95, 0, 4.72], [side * 3.55, 0, 4.35], [side * 3.45, 0, 3.55], [side * 2.7, 0, 2.95], [side * 1.72, 0, 3.05]], 0.17, deep, { parent: cup, steps: 120 });
  await k.globe({ r: 2.12, rotate: [-105, -22, 0], sea: k.shiny([0.62, 0.16, 246], { rough: 0.35, reflect: 0.45, coat: 0.3 }), land: [0.85, 0.16, 140], detail: 110, lift: 0.022, rot: [90, 0, 0], at: [0, 0, 5.32], parent: cup });
  k.stand(shape.star(5, 0.62, 0.27, [0, 3.72]), { at: [0, -0.62, 0.42], h: 0.16, bevel: 0.06, round: 2, face: k.paper([0.985, 0.02, 90], { emissive: k.color([0.985, 0.02, 90]), emissiveIntensity: 0.3 }), lean: -26, parent: cup });
  // Seven days: five done.
  for (let i = 0; i < 7; i++) {
    const a = ((-90 + (i - 3) * 23) * Math.PI) / 180, r = 5.6, done = i < 5, at = [r * Math.cos(a), r * Math.sin(a) * 0.62 + 0.9, 0], stone = k.group({ at });
    k.slab(shape.ellipse(0.62), { h: 0.34, bevel: 0.08, round: 3, face: tone(0.52, 0.19, 290), parent: stone });
    k.slab(shape.ellipse(0.43), { z: 0.34, h: 0.12, bevel: 0.05, round: 3, face: done ? k.lamp([0.9, 0.15, 88], 1.1) : tone(0.34, 0.14, 286), parent: stone });
    if (done) k.glow([at[0], at[1], 0.6], 2.6, [0.85, 0.15, 80], 0.3, { front: true });
  }
  view.tilt = 77; view.at = [0, 0, 3.45]; view.fov = 26; view.zoom = 1.05;
  look.key.from = [-0.7, -0.75, 1.1]; look.key.soft = 0.08; look.sky.axis = [0, -0.8, 0.6]; look.reach = 12; look.centre = [0, 1, 3]; look.vignette = 0.2;
}

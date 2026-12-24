/** The town sign of a capital, with the city, the Andes and the evening sun behind it. */
export default async function cover(k) {
  const { view, look, shape, random } = k;
  k.scene.background = k.color([0.86, 0.13, 72]);
  const layer = (polygons, y, face, h = 0.22) => k.stand(polygons, { at: [0, y, 0], h, bevel: 0.02, face });
  const block = (x0, x1, top) => [{ outer: [[x0, -4], [x1, -4], [x1, top], [x0, top]], holes: [] }];
  layer(shape.ellipse(3.3, 3.3, [1.2, 5.6]), 9, k.lamp([0.97, 0.06, 92], 1.0));
  layer(shape.ellipse(4.9, 4.9, [1.2, 5.6]), 9.6, k.lamp([0.91, 0.115, 82], 1.0));
  const ridge = (points) => [{ outer: [[-15, -4], ...points, [15, -4]], holes: [] }];
  layer(ridge([[-15, 4.2], [-12.4, 6.4], [-11.2, 5.4], [-9.4, 7.5], [-7.7, 5.6], [-6.5, 6.4], [-4.1, 4.2], [-2.3, 5.4], [0, 3.6], [2.8, 5.3], [4.6, 4.1], [7.6, 6.9], [9.4, 5.4], [11.2, 7.2], [15, 4.6]]), 7.2, [0.72, 0.145, 48]);
  layer(ridge([[-15, 3.2], [-12, 4.6], [-9.6, 3.2], [-7.4, 4.5], [-5, 3], [-1, 3.8], [2, 2.6], [5.2, 4], [8.2, 3], [11, 4.6], [15, 3]]), 6, [0.63, 0.15, 36]);
  // The city: towers in the distance, the cathedral and its square in front.
  const far = []; for (let x = -13; x < 13;) { const wide = random.range(0.7, 1.5), tall = random.range(2.6, 5.2); far.push(["add", block(x, x + wide, tall)]); if (random() < 0.35) far.push(["add", block(x + wide * 0.45, x + wide * 0.55, tall + 0.7)]); x += wide + random.range(-0.1, 0.35); }
  layer(shape.combine(far, { box: [-14, -4, 14, 7], res: 50, smooth: 0 }), 4.8, [0.52, 0.145, 26]);
  const small = (x, y) => ["cut", shape.rounded(0.32, 0.46, 0.04, [x, y])];
  const tower = (x) => [["add", block(x - 1.0, x + 1.0, 5.0)], ["add", block(x - 1.2, x + 1.2, 3.55)], ["add", shape.rounded(2.5, 0.2, 0.03, [x, 3.55])], ["add", shape.rounded(2.35, 0.2, 0.03, [x, 5.0])], ["add", shape.ellipse(0.84, 1.05, [x, 5.05])], ["add", block(x - 0.27, x + 0.27, 6.3)], ["add", shape.ellipse(0.32, 0.36, [x, 6.32])], ["add", block(x - 0.055, x + 0.055, 7.35)], ["add", shape.rounded(0.56, 0.11, 0.01, [x, 7.02])], ["cut", shape.rounded(0.66, 1.0, 0.33, [x, 4.28])], ["cut", shape.rounded(0.5, 0.9, 0.25, [x, 2.4])]];
  const church = shape.combine([["add", block(-8.2, -2.6, 2.5)], ["add", [{ outer: [[-7.2, 2.4], [-5.4, 4.3], [-3.6, 2.4]], holes: [] }]], ...tower(-7.75), ...tower(-3.05), ["cut", shape.ellipse(0.42, 0.42, [-5.4, 3.15])], ["cut", shape.rounded(1.3, 3.4, 0.65, [-5.4, 0.4])], ["add", block(3.1, 4.9, 5.3)], ["add", block(3.5, 4.5, 5.9)], ["add", block(4.7, 7.3, 3.1)], ["add", block(7.2, 9.4, 4.7)], ...[0, 1, 2].flatMap((i) => [small(3.62, 4.9 - i * 0.8), small(4.38, 4.9 - i * 0.8), small(7.75, 4.2 - i * 0.8), small(8.6, 4.2 - i * 0.8)])], { box: [-12, -4, 12, 8.5], res: 80, smooth: 0 });
  layer(church, 3.2, [0.4, 0.12, 22]);
  const palm = (x, y, size, lean) => {
    const crown = [x + lean, y], steps = [["add", shape.band(shape.curve([[x, -4], [x + lean * 0.3, y - 2], crown], 10), 0.24 * size)]];
    for (const [a, far, drop] of [[-28, 1.45, 0.75], [4, 1.95, 0.95], [38, 1.85, 0.75], [76, 1.35, 0.3], [112, 1.4, 0.32], [146, 1.85, 0.8], [178, 1.95, 1.0], [210, 1.45, 0.75]]) {
      const c = Math.cos((a * Math.PI) / 180) * far * size, s = Math.sin((a * Math.PI) / 180) * far * size;
      steps.push(["add", shape.band(shape.curve([crown, [crown[0] + c * 0.5, crown[1] + s * 0.62 + 0.16 * size], [crown[0] + c, crown[1] + s - drop * size]], 12), 0.36 * size, { caps: false, taper: (t) => 0.12 + 0.95 * Math.sin(Math.min(1, 0.12 + t * 0.88) * Math.PI) ** 0.7 })]);
    }
    return steps;
  };
  layer(shape.combine([...palm(6.15, 5.3, 1.05, 0.3)], { box: [-14, -4, 14, 8], res: 70 }), 2.2, [0.33, 0.1, 25]);
  // The sign.
  const sign = k.group({ at: [0.1, 0, 0.12], rot: [0, 0, 7] }), black = [0.22, 0.02, 60];
  for (const x of [-2.9, 2.9]) k.rod(0.17, 5.5, k.shiny([0.86, 0.005, 250], { metal: 0.7, rough: 0.35, reflect: 0.9 }), { at: [x, 0.1, -3.2], parent: sign });
  k.stand(shape.rounded(9.1, 4.3, 0.42, [0, 2.1]), { at: [0, -0.1, 0], h: 0.16, bevel: 0.04, round: 3, face: [0.9, 0.172, 95], parent: sign });
  k.stand(shape.combine([["add", shape.rounded(8.62, 3.82, 0.3, [0, 2.1])], ["cut", shape.rounded(8.34, 3.54, 0.2, [0, 2.1])]], { res: 90 }), { at: [0, -0.26, 0], h: 0.02, bevel: 0, face: black, parent: sign, cast: false });
  k.stand(shape.move(k.letters("Lima", { size: 2.15 }), 0, 2.15), { at: [0, -0.26, 0], h: 0.03, bevel: 0.005, face: black, parent: sign, cast: false });
  // Grass at its feet.
  const blades = (seed, base, tall) => { const dice = k.dice(seed), ring = [[-15, -5]]; for (let x = -15; x < 15; x += 0.34) ring.push([x, base + Math.sin(x * 0.5 + seed.length) * 0.3], [x + dice.range(0.06, 0.26), base + dice.range(tall * 0.4, tall)]); ring.push([15, base], [15, -5]); return [{ outer: ring, holes: [] }]; };
  layer(blades("back", -0.85, 0.62), 0.9, [0.55, 0.13, 135]);
  layer(blades("front one", -1.45, 0.72), -0.9, [0.44, 0.115, 142]);
  view.tilt = 86; view.at = [0, 0, 2.75]; view.fov = 22; view.zoom = 1.02;
  look.key.from = [-0.75, -1, 0.95]; look.key.soft = 0.1; look.sky.axis = [0, -1, 0.2]; look.reach = 14; look.centre = [0, 3, 2]; look.vignette = 0.12;
}

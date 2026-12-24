/** Colombia as a cake: half yellow, a quarter blue, a quarter red, with the little flag in the middle. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  k.ground(tone(0.72, 0.125, 210));
  const plate = [[0, 0], [2.7, 0], [3.0, 0.08], [4.55, 0.42], [4.72, 0.5], [4.6, 0.56], [3.1, 0.2], [2.8, 0.14], [0, 0.14]];
  k.lathe(plate, k.shiny([0.985, 0.004, 220], { rough: 0.35, coat: 0.4, reflect: 0.5 }), { sides: 128 });
  const slices = [{ from: 0, to: 180, colour: "#ffcd00" }, { from: 180, to: 270, colour: "#003087" }, { from: 270, to: 360, colour: "#c8102e" }];
  const start = 170, radius = 3.5, height = 1.55;
  for (const [index, { from, to, colour }] of slices.entries()) {
    const middle = ((90 - (from + to) / 2 - start) * Math.PI) / 180, out = index === 2 ? 1.0 : 0.05, holder = k.group({ at: [Math.cos(middle) * out, Math.sin(middle) * out, 0.16] });
    const piece = shape.sector(radius, 0, from + start, to + start), inner = shape.sector(radius - 0.05, 0, from + start + 0.4, to + start - 0.4);
    k.slab(piece, { h: height * 0.42, bevel: 0.05, round: 3, face: colour, parent: holder });
    k.slab(inner, { z: height * 0.42, h: height * 0.16, bevel: 0.02, face: [0.98, 0.012, 85], parent: holder });
    k.slab(piece, { z: height * 0.58, h: height * 0.42, bevel: 0.09, round: 4, face: colour, parent: holder });
  }
  k.rod(0.055, 4.3, k.paper([0.86, 0.06, 80]), { at: [-0.05, 0.1, 0.2] });
  const flag = await k.flagCloth("co", { height: 1.75, fold: 0.13, waves: 1.3, phase: 0.4, sag: 0.05, hang: 0.05, px: 1000, shine: 0.3 });
  flag.rotation.set(Math.PI / 2, 0, 0); flag.position.set(1.28, 0.1, 3.55);
  view.tilt = 48; view.at = [0.25, 0.2, 1.05]; view.zoom = 1.24;
  look.key.from = [-0.85, -0.28, 1.05]; look.key.soft = 0.1;
}

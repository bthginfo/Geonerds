/** Three pairs of brackets, one inside the other, and the answer in the middle. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.8, 0.15, 74));
  const bracket = (half, high, thick, arm) => [{ outer: [[-half, -high], [-half + arm, -high], [-half + arm, -high + thick], [-half + thick * 1.12, -high + thick], [-half + thick * 1.12, high - thick], [-half + arm, high - thick], [-half + arm, high], [-half, high]], holes: [] }];
  const pairs = [
    { half: 7.35, high: 3.95, thick: 0.95, arm: 2.5, h: 1.5, colour: [0.6, 0.2, 33] },
    { half: 5.05, high: 2.85, thick: 0.8, arm: 1.95, h: 1.05, colour: [0.7, 0.19, 45] },
    { half: 3.15, high: 1.95, thick: 0.64, arm: 1.3, h: 0.65, colour: [0.985, 0.012, 85] },
  ];
  for (const { half, high, thick, arm, h, colour } of pairs) for (const side of [1, -1]) {
    const piece = shape.buffer(bracket(half, high, thick, arm), -0.02, { res: 60 });
    k.slab(side > 0 ? piece : shape.turn(piece, 180), { h, bevel: 0.07, round: 3, face: colour });
  }
  const ball = await k.globe({ r: 1.3, rotate: [-14, -22, 0], sea: [0.52, 0.14, 245], land: accent.paper, lift: 0.028, smooth: 0.02, detail: 110, at: [0, 0, 1.35] });
  ball.rotation.set(0.45, -0.14, 0);
  view.tilt = 27; view.turn = -9; view.at = [0, 0, 0.5]; view.zoom = 1; look.key.soft = 0.1;
}

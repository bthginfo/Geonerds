/** A field of letters; two trails are found and light up: MADRID and OSLO. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.27, 0.095));
  const field = ["TKLOANU", "MAOSLPE", "ENDRSIR", "BIRIDOH", "UGAMETA", "SOLNKVI"], step = 2.05;
  const place = (column, row) => [(column - 3) * step, (2.5 - row) * step];
  const trails = [
    { cells: [[0, 1], [1, 1], [2, 2], [3, 2], [3, 3], [4, 3]], colour: accent.sun, text: [0.3, 0.08, 70] },
    { cells: [[3, 0], [3, 1], [4, 1], [5, 0]], colour: [0.8, 0.13, 215], text: [0.27, 0.09, 235] },
  ];
  const lit = new Map();
  trails.forEach((trail) => trail.cells.forEach(([x, y]) => lit.set(`${x},${y}`, trail)));
  for (const { cells, colour } of trails) {
    const line = cells.map(([x, y]) => place(x, y));
    k.slab(shape.buffer(shape.band(line, 0.62), 0.12, { res: 60 }), { h: 0.24, bevel: 0.09, round: 4, face: k.lamp(colour, 1.02) });
    for (const [x, y] of shape.walk(line, 0.45).map(({ at }) => at)) k.glow([x, y, 0.3], 3.4, colour, 0.05, { sharp: 1.6 });
  }
  for (const [y, row] of field.entries()) for (const [x, letter] of [...row].entries()) {
    const trail = lit.get(`${x},${y}`), at = place(x, y);
    k.slab(shape.ellipse(0.79), { h: trail ? 0.5 : 0.24, bevel: 0.08, round: 4, face: trail ? k.lamp(trail.colour, 1.06) : tone(0.4, 0.105), at: [...at, 0] });
    k.slab(k.letters(letter, { size: 0.82 }), { h: 0.06, bevel: 0.012, face: trail ? trail.text : tone(0.86, 0.05), at: [...at, trail ? 0.5 : 0.24] });
  }
  view.tilt = 24; view.turn = 10; view.roll = 0; view.at = [-0.05, 0.95, 0]; view.zoom = 1.12; look.key.soft = 0.09; look.vignette = 0.3;
}

/** More or fewer? One pawn is ten million people: a crowd on little Nigeria, three on wide Australia. Both at the same scale. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, random } = k;
  k.ground(tone(0.66, 0.11));
  const earth = await k.world(50, 0.02), perKilometre = 0.00262;
  const lay = (code, lon, lat, parts) => { const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-lon, -lat]), { fit: { type: "MultiPoint", coordinates: [[lon - 1, lat], [lon + 1, lat]] }, box: [2 * 111.2 * Math.cos((lat * Math.PI) / 180) * perKilometre, 100], clip: null }); return shape.centre(shape.largest(map.shape(earth.get(code), 0.01), parts)); };
  const countries = [
    { body: shape.turn(lay("NGA", 8, 9.5, 1), 4), at: [-0.95, -2.35], people: 24, face: accent.sun },
    { body: lay("AUS", 134, -26, 2), at: [0.55, 1.75], people: 3, face: [0.71, 0.18, 346] },
  ];
  const colours = [accent.coral, accent.paper, [0.55, 0.19, 262], accent.red, [0.6, 0.2, 300], accent.paper, [0.72, 0.13, 232]].map((value) => k.shiny(value, { rough: 0.32, coat: 0.5, reflect: 0.55 }));
  const pawn = (x, y, z, size, i) => {
    const piece = k.group({ at: [x, y, z], size, rot: [random.range(-2.5, 2.5), random.range(-2.5, 2.5), 0] }), skin = colours[i % colours.length];
    k.lathe([[0, 0], [0.27, 0], [0.285, 0.03], [0.285, 0.1], [0.25, 0.15], [0.17, 0.22], [0.115, 0.4], [0.085, 0.66], [0.165, 0.7], [0.175, 0.735], [0.16, 0.77], [0.07, 0.8], [0, 0.8]], skin, { parent: piece, sides: 40 });
    k.ball(0.19, skin, { at: [0, 0, 0.95], parent: piece });
  };
  for (const { body, at, people, face } of countries) {
    const board = shape.move(body, ...at), top = 0.62;
    k.slab(shape.buffer(board, 0.24, { res: 50, blur: 0.08 }), { h: 0.12, bevel: 0.02, face: tone(0.77, 0.095) });
    k.slab(board, { z: 0.12, h: 0.5, bevel: 0.05, round: 2, face });
    // The people stand on a honeycomb that has just as many cells as needed.
    const main = shape.largest(board, 1)[0].outer, [x0, y0, x1, y1] = shape.bounds([{ outer: main, holes: [] }]);
    const room = shape.buffer([{ outer: main, holes: [] }], -0.3, { res: 60 }), free = ([x, y]) => room.some(({ outer }) => shape.inside([x, y], outer));
    let spots = [];
    if (people > 5) for (let step = 1.6; step > 0.3 && spots.length < people; step -= 0.004) {
      spots = [];
      for (let row = 0, y = y0 + 0.3; y < y1; y += step * 0.866, row++) for (let x = x0 + ((row % 2) * step) / 2; x < x1; x += step) if (free([x, y])) spots.push([x, y]);
    } else spots = [[-3.1, -0.1], [0.35, 1.35], [3.3, -0.7]].map(([x, y]) => [x + at[0], y + at[1]]);
    spots.slice(0, people).sort((a, b) => b[1] - a[1]).forEach(([x, y], i) => pawn(x + random.range(-0.03, 0.03), y + random.range(-0.03, 0.03), top, 1.22, Math.floor(random() * 60) + i));
  }
  view.tilt = 45; view.turn = -3; view.at = [0.2, 0.55, 0.6]; view.fov = 30; view.zoom = 1.2;
  look.key.from = [-0.8, 0.12, 1.0]; look.key.soft = 0.085;
}

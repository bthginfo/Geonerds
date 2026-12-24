/** The rays of the Seychelles, drawn in outline; a broad brush lays down the third colour. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.7, 0.16));
  const sheet = k.group({ rot: [0, 0, -5] }), w = 13.4, h = 6.7, x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
  k.slab(shape.rounded(w + 1.5, h + 1.5, 0.25), { h: 0.16, face: [0.985, 0.006, 90], parent: sheet });
  const at = (u, v) => [x0 + u * w, y0 + v * h], corner = at(0, 0);
  const rays = [
    { colour: "#003d88", ring: [corner, at(0, 1), at(1 / 3, 1)], done: 1 },
    { colour: "#fcd955", ring: [corner, at(1 / 3, 1), at(2 / 3, 1)], done: 1 },
    { colour: "#d92223", ring: [corner, at(2 / 3, 1), at(1, 1), at(1, 2 / 3)], done: 0.62 },
    { colour: null, ring: [corner, at(1, 2 / 3), at(1, 1 / 3)] },
    { colour: null, ring: [corner, at(1, 1 / 3), at(1, 0)] },
  ];
  const tip = at(0.66, 0.6);
  for (const { colour, ring, done } of rays) {
    if (!colour) continue;
    let area = shape.buffer([{ outer: ring, holes: [] }], -0.05, { res: 70 });
    if (done < 1) {
      const strokes = [];
      const along = Math.atan2(at(0.83, 0.92)[1] - corner[1], at(0.83, 0.92)[0] - corner[0]);
      for (let i = -9; i <= 9; i++) {
        const angle = along + i * 0.021, reach = 9.35 + Math.sin(i * 1.7) * 0.34 + Math.cos(i * 0.9 + 1) * 0.3 - Math.abs(i) * 0.045;
        strokes.push(["add", shape.band([corner, [corner[0] + Math.cos(angle) * reach, corner[1] + Math.sin(angle) * reach]], 0.36)]);
      }
      area = shape.combine([...strokes, ["keep", area]], { box: [x0, y0, x1, y1], res: 80, smooth: 1 });
    }
    k.slab(area, { z: 0.16, h: 0.075, bevel: 0.035, round: 3, face: k.shiny(colour, { rough: 0.6, reflect: 0.1 }), parent: sheet });
  }
  const ink = k.paper([0.25, 0.03, 330]);
  const lines = rays.slice(1).map(({ ring }) => shape.band([corner, ring[1]], 0.1));
  const inner = [{ outer: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], holes: [] }];
  k.slab(shape.combine([["add", shape.buffer(inner, 0.07, { res: 60 })], ["cut", shape.buffer(inner, -0.05, { res: 60 })], ...lines.map((line) => ["add", line]), ["keep", shape.buffer(inner, 0.07, { res: 60 })]], { res: 90, box: [x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3], smooth: 0 }), { z: 0.16, h: 0.05, bevel: 0.012, face: ink, parent: sheet });
  // The brush: bristles, ferrule, handle.
  const brush = k.group({ parent: sheet, at: [tip[0] + 0.42, tip[1] + 0.5, 0.3], rot: [0, 0, -42] }), red = k.shiny("#d92223", { rough: 0.5, coat: 0.3, reflect: 0.2 });
  const lean = k.group({ parent: brush, rot: [0, 0, 0] });
  lean.rotation.x = 0.5;
  const flat = (profile, material, thick, from) => { const part = k.slab(profile, { h: thick, bevel: thick * 0.3, round: 5, face: material, z: -thick / 2, parent: lean }); part.position.y = from; return part; };
  flat([{ outer: [[-0.72, 0.15], [-0.5, 0.02], [-0.2, -0.06], [0.15, -0.05], [0.5, 0.03], [0.72, 0.16], [0.86, 0.95], [-0.86, 0.95]], holes: [] }], red, 0.42, 0);
  flat([{ outer: [[-0.86, 0.85], [0.86, 0.85], [0.9, 1.9], [-0.9, 1.9]], holes: [] }], k.paper([0.62, 0.09, 60]), 0.5, 0);
  flat(shape.rounded(1.98, 1.15, 0.12, [0, 2.35]), k.shiny([0.86, 0.01, 90], { metal: 1, rough: 0.22 }), 0.68, 0);
  flat(shape.buffer([{ outer: shape.curve([[-0.86, 2.8], [-0.8, 3.5], [-0.36, 4.6], [-0.42, 6.4], [-0.36, 8.6], [0, 9.1], [0.36, 8.6], [0.42, 6.4], [0.36, 4.6], [0.8, 3.5], [0.86, 2.8]], 8), holes: [] }], 0.02, { res: 40 }), k.shiny(accent.sun, { rough: 0.3, coat: 0.6 }), 0.55, 0);
  view.tilt = 22; view.at = [0.2, 0.3, 0]; view.zoom = 1.07; look.key.soft = 0.09;
}

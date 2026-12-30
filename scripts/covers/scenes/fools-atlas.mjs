/** A page of the atlas with Italy standing on its head, and the paper fish that gives the prank away. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.53, 0.14));
  const W = 14.6, H = 9.5, page = k.group({ at: [0.15, 0.1, 0], rot: [0, 0, -5] });

  // The atlas: its cover, a pile of pages, and the open page on top.
  k.slab(shape.rounded(W + 1.5, H + 1.3, 0.4, [-0.15, -0.05]), { h: 0.3, bevel: 0.07, round: 3, face: tone(0.33, 0.1), parent: page });
  for (let i = 0; i < 5; i++) k.slab(shape.rounded(W + 0.7, H + 0.7, 0.16, [0.3 - i * 0.07, -0.26 + i * 0.06]), { z: 0.3 + i * 0.075, h: 0.06, bevel: 0.012, face: i % 2 ? [0.93, 0.03, 88] : [0.965, 0.022, 90], parent: page });
  const top = 0.68;
  k.slab(shape.rounded(W, H, 0.06), { z: top, h: 0.02, bevel: 0.004, face: tone(0.88, 0.052), parent: page });

  const earth = await k.world(50, 0.012);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([37, 47]).rotate([-13.5, 0]), { fit: { type: "MultiPoint", coordinates: [[1, 36.4], [26, 36.4], [13.5, 48.4]] }, box: [W, H], clip: [W, H] });
  k.print((ctx) => { ctx.strokeStyle = k.css(tone(0.74, 0.075)); ctx.lineWidth = 0.035; for (const line of map.graticule()) { ctx.beginPath(); line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); } }, { area: [W, H], z: top + 0.024, parent: page });

  const peach = [0.85, 0.085, 58], green = [0.85, 0.09, 142], violet = [0.8, 0.075, 300], pink = [0.84, 0.08, 12], cream = [0.93, 0.06, 95], mint = [0.85, 0.065, 180];
  const colours = { FRA: peach, ESP: violet, CHE: green, DEU: cream, AUT: pink, SVN: mint, HRV: peach, BIH: green, HUN: violet, SRB: cream, MNE: violet, ALB: peach, GRC: pink, MKD: mint, BGR: green, ROU: peach, TUN: mint, DZA: cream, SVK: green, CZE: violet, MLT: green, LIE: violet, TUR: mint, Kosovo: pink, XKX: pink, UKR: cream, MDA: pink, POL: mint, LBY: peach };
  for (const [code, object] of earth.countries) {
    const ink = colours[code], land = ink ? map.shape(object, 0.004) : [];
    if (land.length) k.slab(shape.buffer(land, -0.018, { res: 70, smooth: 0 }), { z: top + 0.02, h: 0.1, bevel: 0.018, face: ink, parent: page });
  }

  // Italy, cut out and put back upside down; Sardinia has stayed where it is.
  const parts = map.shape(earth.get("ITA"), 0.02), [west] = map.at(10.2, 40), stays = parts.filter(({ outer }) => outer.every(([x]) => x < west)), boot = parts.filter((part) => !stays.includes(part));
  const [x0, y0, x1, y1] = shape.bounds(boot), middle = [(x0 + x1) / 2, (y0 + y1) / 2];
  k.slab(stays, { z: top + 0.02, h: 0.1, bevel: 0.018, face: accent.sun, parent: page });
  k.slab(shape.turn(shape.move(boot, -middle[0], -middle[1]), 180), { h: 0.3, bevel: 0.05, round: 3, face: accent.sun, at: [middle[0] - 0.1, middle[1] + 0.1, top + 0.4], rot: [3, -3, 2], parent: page });

  // The scale around the map.
  k.print((ctx) => {
    const ink = k.css([0.3, 0.03, 60]), bar = 0.17, dash = 1.217;
    ctx.fillStyle = k.css([0.985, 0.015, 90]); ctx.fillRect(-W / 2 - 0.36, -H / 2 - 0.36, W + 0.72, H + 0.72); ctx.clearRect(-W / 2, -H / 2, W, H);
    ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = 0.035; ctx.strokeRect(-W / 2, -H / 2, W, H); ctx.strokeRect(-W / 2 - bar, -H / 2 - bar, W + 2 * bar, H + 2 * bar);
    for (let i = 0; i < W / dash; i += 2) for (const y of [-H / 2 - bar, H / 2]) ctx.fillRect(-W / 2 + i * dash, y, Math.min(dash, W - i * dash), bar);
    for (let i = 0; i < H / dash; i += 2) for (const x of [-W / 2 - bar, W / 2]) ctx.fillRect(x, -H / 2 + i * dash, bar, Math.min(dash, H - i * dash));
  }, { area: [W + 0.8, H + 0.8], z: top + 0.03, parent: page });

  // The fish of the season in layers of paper.
  const s = 0.069, cut = (d) => shape.group(shape.fromPath(d, 14).map((ring) => ring.map(([x, y]) => [x * s, -y * s]))), dot = (x, y, r) => shape.ellipse(r * s, r * s, [x * s, -y * s], 48);
  const tail = cut("M-26 0L-52-22C-46-8-46 8-52 22Z"), inner = cut("M-27 0L-48-15C-44-5-44 5-48 15Z"), fins = cut("M-12-17C-4-32 10-33 20-28 14-24 14-20 15-16ZM-8 17C-4 27 4 30 12 28 9 24 9 21 10 17Z");
  const body = cut("M-34 0C-22-20 0-26 20-22 38-18 48-8 52 1 47 11 36 19 20 22 0 26-22 19-34 0Z"), head = cut("M24-21.2C39-17 48-8 52 1 47 11 38 18 25 21 32 8 32-8 24-21.2Z");
  const fish = k.group({ at: [3.05, 1.35, 2.2], rot: [5, 6, 17], size: 1.06, parent: page }), layer = (shapes, z, h, face, extra) => k.slab(shapes, { z, h, bevel: 0.025, round: 2, face, parent: fish, ...extra });
  const dark = [0.55, 0.17, 32], light = [0.84, 0.085, 38];
  layer(shape.buffer([...tail, ...fins, ...body], 0.14, { res: 60 }), 0, 0.1, accent.paper);
  layer([...tail, ...fins], 0.1, 0.09, dark);
  layer(inner, 0.19, 0.06, light);
  layer(body, 0.12, 0.17, accent.coral, { bevel: 0.05 });
  layer(shape.buffer(head, -0.02, { res: 60 }), 0.29, 0.07, light);
  layer([[-14, -5, 3], [-2, 7, 3], [6, -9, 3], [-17, 8, 2.4], [12, 10, 2.4]].flatMap((one) => dot(...one)), 0.29, 0.05, dark);
  layer(dot(36, -5, 6), 0.36, 0.07, [1, 0, 0]);
  layer(dot(37.6, -5, 3), 0.43, 0.05, accent.ink);
  layer(shape.band([[50 * s, -5 * s], [44 * s, -8 * s], [39 * s, -7 * s]], 0.14), 0.36, 0.03, dark);

  view.tilt = 17; view.zoom = 0.87; view.at = [0.1, -0.35, 0.4]; look.key.soft = 0.09;
}

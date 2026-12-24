/** South America as a jigsaw; Bolivia hovers over its place. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.47, 0.14));
  const earth = await k.world(50, 0.02);
  const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([62, 13]), { fit: { type: "MultiPoint", coordinates: [[-82, -13], [-41, -13], [-62, 9.5], [-62, -33]] }, box: [17, 14.6], at: [0.2, 0.2], clip: [34, 26] });
  const colours = { BRA: [0.74, 0.16, 150], PER: accent.coral, BOL: accent.sun, COL: [0.86, 0.12, 95], ECU: [0.76, 0.14, 345], VEN: [0.72, 0.13, 300], CHL: [0.74, 0.17, 45], ARG: [0.8, 0.095, 225], PRY: [0.78, 0.12, 185], URY: [0.9, 0.05, 90], GUY: [0.8, 0.13, 60], SUR: [0.78, 0.11, 200], "French Guiana": [0.75, 0.1, 280] };
  const own = new Map(Object.keys(colours).filter((code) => earth.countries.has(code)).map((code) => [code, map.shape(earth.get(code), 0.02)]));
  const pairs = [["BRA", "BOL", 0.5], ["PER", "BOL", 0.42], ["BOL", "PRY", 0.55], ["CHL", "BOL", 0.6], ["BOL", "ARG", 0.35], ["BRA", "PER", 0.42], ["COL", "BRA", 0.5], ["COL", "PER", 0.45], ["PER", "ECU", 0.5], ["VEN", "BRA", 0.35], ["COL", "VEN", 0.5], ["BRA", "PRY", 0.45], ["ARG", "PRY", 0.5], ["ARG", "CHL", 0.72], ["BRA", "URY", 0.5], ["ARG", "URY", 0.5], ["BRA", "GUY", 0.5]];
  const plus = new Map(), minus = new Map(), put = (bin, code, knob) => (bin.get(code) ?? bin.set(code, []).get(code)).push(knob);
  for (const [a, b, where] of pairs) {
    if (!own.has(a) || !own.has(b)) continue;
    const line = map.line(earth.border(a, b)).sort((p, q) => q.length - p.length)[0];
    if (!line) continue;
    const length = line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0), spots = shape.walk(line, length / 24), spot = spots[Math.round(where * (spots.length - 1))], ahead = spots[Math.min(spots.length - 1, Math.round(where * (spots.length - 1)) + 2)], before = spots[Math.max(0, Math.round(where * (spots.length - 1)) - 2)];
    let nx = -(ahead.at[1] - before.at[1]), ny = ahead.at[0] - before.at[0]; const size = Math.hypot(nx, ny) || 1; nx /= size; ny /= size;
    const into = [spot.at[0] + nx * 0.35, spot.at[1] + ny * 0.35];
    if (!own.get(b).some(({ outer }) => shape.inside(into, outer))) { nx = -nx; ny = -ny; }
    const r = ["URY", "ECU", "GUY"].includes(a) || ["URY", "ECU", "GUY"].includes(b) ? 0.2 : 0.29;
    const knob = (grow) => [...shape.band([[spot.at[0] - nx * r, spot.at[1] - ny * r], [spot.at[0] + nx * r * 0.9, spot.at[1] + ny * r * 0.9]], r * 1.05 + grow * 2, { caps: false }), ...shape.ellipse(r + grow, r + grow, [spot.at[0] + nx * r * 1.45, spot.at[1] + ny * r * 1.45], 40)];
    put(plus, a, knob(0)); put(minus, b, knob(0.055));
  }
  const all = [...own.values()].flat(), rest = [...earth.countries].filter(([code]) => !own.has(code) && ["PAN", "CRI"].includes(code)).flatMap(([, object]) => map.shape(object, 0.02));
  // The tray under the pieces.
  k.slab(shape.buffer([...all, ...rest], 0.42, { box: [-14, -11, 14, 11], blur: 0.12, res: 36 }), { h: 0.12, bevel: 0.02, face: tone(0.58, 0.13) });
  k.slab(shape.buffer(all, 0.12, { box: [-14, -11, 14, 11], res: 40 }), { z: 0.12, h: 0.06, bevel: 0.01, face: tone(0.35, 0.11) });
  for (const [code, parts] of own) {
    const cut = shape.combine([["add", shape.buffer(parts, -0.022, { res: 80, smooth: 0 })], ...(plus.get(code) ?? []).flatMap((knob) => knob.map((part) => ["add", [part]])), ...(minus.get(code) ?? []).flatMap((knob) => knob.map((part) => ["cut", [part]]))], { box: [-14, -11, 14, 11], res: 80, smooth: 1, minArea: 0.02 }), piece = shape.buffer(shape.buffer(cut, -0.035, { res: 80, smooth: 0 }), 0.035, { res: 80, minArea: 0.05 }).map(({ outer, holes }) => ({ outer, holes: holes.filter((hole) => Math.abs(shape.signedArea(hole)) > 0.08) }));
    const lifted = code === "BOL";
    if (!lifted) { k.slab(piece, { z: 0.14, h: 0.42, bevel: 0.06, round: 3, face: colours[code] }); continue; }
    const [x0, y0, x1, y1] = shape.bounds(piece), middle = [(x0 + x1) / 2, (y0 + y1) / 2];
    k.slab(shape.move(piece, -middle[0], -middle[1]), { h: 0.42, bevel: 0.06, round: 3, face: colours[code], at: [middle[0] + 0.25, middle[1] + 0.45, 2.1], rot: [6, 9, -9], size: 1.06 });
  }
  view.tilt = 27; view.turn = -10; view.at = [-0.3, 0.75, 0.2]; view.zoom = 1.04; look.key.soft = 0.08;
}

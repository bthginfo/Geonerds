/** Western Europe as a board of land and power: three realms, their castles, and an arrow across the border. */
export default async function cover(k) {
  const { view, look, tone, shape, THREE } = k;
  k.ground(tone(0.36, 0.115));
  const earth = await k.world(50, 0.02);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([40, 55]).rotate([-5, 0]).center([0, 47]), { fit: { type: "MultiPoint", coordinates: [[-9.5, 47], [19, 47], [4, 37], [4, 57]] }, box: [16.4, 17.4], at: [-0.2, 0.4], clip: [44, 36] });
  const realms = {
    rose: { face: [0.66, 0.21, 8], codes: { FRA: 0.95, ESP: 0.62, PRT: 0.62, BEL: 0.62, LUX: 0.62, AND: 0.62 } },
    blue: { face: [0.6, 0.15, 248], codes: { DEU: 0.8, NLD: 0.55, DNK: 0.55, POL: 0.55, CZE: 0.55, AUT: 0.55 } },
    gold: { face: [0.85, 0.155, 86], codes: { ITA: 0.68, CHE: 0.55, SVN: 0.5, HRV: 0.5, SMR: 0.68, VAT: 0.68 } },
    mint: { face: [0.78, 0.11, 178], codes: { GBR: 0.6, IRL: 0.5 } },
  };
  const taken = Object.values(realms).flatMap(({ codes }) => Object.keys(codes)), rest = ["NOR", "SWE", "FIN", "HUN", "SVK", "ROU", "BGR", "SRB", "BIH", "MNE", "ALB", "MKD", "GRC", "Kosovo", "LTU", "LVA", "EST", "BLR", "UKR", "MDA", "RUS", "MAR", "DZA", "TUN", "LBY", "MLT", "LIE", "MCO"];
  const all = map.shape(earth.join([...taken, ...rest]), 0.03);
  k.slab(shape.buffer(all, 0.3, { box: [-16, -14, 16, 14], blur: 0.1, res: 36 }), { h: 0.1, bevel: 0.03, face: tone(0.47, 0.135) });
  k.slab(map.shape(earth.join(rest), 0.03), { z: 0.05, h: 0.3, bevel: 0.05, face: [0.93, 0.035, 60] });
  for (const { face, codes } of Object.values(realms)) for (const [code, h] of Object.entries(codes)) k.slab(map.shape(earth.get(code), 0.015), { z: 0.05, h, bevel: 0.07, round: 3, inset: 0.025, face });
  const stone = [0.965, 0.014, 75], shade = [0.86, 0.025, 60];
  /** A castle: four towers, walls with battlements, a keep with a banner. */
  const castle = (lon, lat, z, roof, size) => {
    const [x, y] = map.at(lon, lat), base = k.group({ at: [x, y, z], rot: [0, 0, 20], size });
    const tower = (at, r, h, cap) => { k.rod(r, h, stone, { at, parent: base, top: r * 0.94 }); k.rod(r * 1.16, 0.14, stone, { at: [at[0], at[1], (at[2] ?? 0) + h - 0.02], parent: base }); k.rod(r * 1.3, cap, roof, { top: 0.01, at: [at[0], at[1], (at[2] ?? 0) + h + 0.1], parent: base }); k.slab(shape.rounded(r * 0.42, r * 0.8, r * 0.2), { h: 0.02, bevel: 0, face: [0.42, 0.05, 30], parent: k.group({ parent: base, at: [at[0], at[1] - r * 0.985, (at[2] ?? 0) + h * 0.68], rot: [90, 0, 0] }), cast: false }); };
    const half = 0.92;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower([sx * half, sy * half, 0], 0.34, 1.28, 0.66);
    for (const [cx, cy, turn] of [[0, -half, 0], [0, half, 0], [-half, 0, 90], [half, 0, 90]]) {
      const wall = k.group({ at: [cx, cy, 0], rot: [0, 0, turn], parent: base });
      k.add(new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.24, 0.82), k.paper(stone)), { at: [0, 0, 0.41], parent: wall });
      for (let i = -2; i <= 2; i++) k.add(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.26, 0.17), k.paper(stone)), { at: [i * 0.31, 0, 0.9], parent: wall });
    }
    k.stand(shape.combine([["add", shape.rounded(0.5, 0.36, 0.02, [0, 0.18])], ["add", shape.ellipse(0.25, 0.25, [0, 0.34])]], { res: 140 }), { at: [0, -half - 0.11, 0], h: 0.03, bevel: 0, face: [0.42, 0.07, 45], parent: base });
    k.add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 1.75), k.paper(shade)), { at: [0, 0.1, 0.87], parent: base });
    tower([0, 0.1, 1.6], 0.42, 0.62, 0.86);
    k.rod(0.03, 1.0, [0.95, 0.01, 80], { at: [0, 0.1, 2.9], parent: base });
    k.stand([{ outer: [[0, 0], [1.02, 0.25], [0, 0.56]], holes: [] }], { at: [0.02, 0.13, 3.28], h: 0.05, bevel: 0.01, face: k.paper(roof, { emissive: k.color(roof), emissiveIntensity: 0.55 }), parent: base });
  };
  castle(2.6, 46.6, 0.98, realms.rose.face, 1.02);
  castle(10.6, 50.9, 0.84, realms.blue.face, 0.84);
  castle(11.6, 44.0, 0.72, realms.gold.face, 0.62);
  castle(-1.6, 52.6, 0.64, realms.mint.face, 0.62);
  castle(-4.2, 40.6, 0.66, realms.rose.face, 0.6);
  view.tilt = 52; view.turn = -6; view.fov = 30; view.at = [0.35, 0.75, 1.1]; view.zoom = 1.15; look.key.soft = 0.085; look.key.from = [-0.85, 0.1, 1.05];
}

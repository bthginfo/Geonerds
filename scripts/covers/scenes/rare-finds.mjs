/** Dozens of plain country tokens; one of them, Sri Lanka, is a gem. */
export default async function cover(k) {
  const { view, look, tone, shape, random, THREE } = k;
  k.ground(tone(0.33, 0.12));
  const earth = await k.world(50, 0.02);
  const codes = ["FRA", "ESP", "POL", "ROU", "BOL", "ZWE", "NGA", "EGY", "SAU", "MNG", "AUS", "DZA", "TUR", "CZE", "HUN", "KEN", "ETH", "ZAF", "NAM", "PER", "BRA", "COL", "PRY", "URY", "GHA", "TZA", "IRN", "BGR", "BLR", "AUT", "ISL", "CIV", "MLI", "NER", "SDN", "ZMB", "BWA", "GAB", "GIN", "UGA", "CMR", "BFA", "MDG", "KHM", "THA", "GTM", "HND", "NIC", "ECU", "SRB", "BIH", "LTU", "LVA", "EST"];
  const outline = (code, size) => {
    const object = earth.get(code), [lon, lat] = k.geoCentroid(object);
    const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-lon, -lat]), { fit: object, box: [4, 4], clip: null });
    const main = shape.largest(map.shape(object, 0.01), 1), area = Math.abs(shape.signedArea(main[0].outer));
    return shape.centre(shape.scale(main, Math.sqrt(size / area)));
  };
  let next = 0;
  for (let row = -4; row <= 4; row++) for (let column = -5; column <= 5; column++) {
    const x = (column + (row % 2 ? 0.5 : 0)) * 2.35 + random.range(-0.14, 0.14), y = row * 1.98 + random.range(-0.12, 0.12);
    if (Math.hypot(x, y * 1.05) < 2.35) continue;
    const code = codes[(next++ * 7) % codes.length];
    k.slab(outline(code, 1.85), { h: 0.3, bevel: 0.05, round: 2, face: tone(random.range(0.66, 0.78), 0.055, 305), at: [x, y, random.range(0, 0.03)], rot: [0, 0, random.range(-14, 14)] });
  }
  // The gem: the outline of Sri Lanka in a few straight cuts, with facets rising to a table.
  const rough = outline("LKA", 6.6)[0].outer, girdle = shape.simplify(rough, 0.13), points = girdle.length;
  const rings = [[1.0, 0.1], [1.06, 0.62], [0.78, 1.2], [0.5, 1.5]].map(([factor, z], i) => girdle.map(([x, y], n) => { const [bx, by] = girdle[(n + 1) % points], t = i % 2 ? 0.5 : 0; return new THREE.Vector3((x + (bx - x) * t) * factor, (y + (by - y) * t) * factor, z); }));
  const corners = [], face = (a, b, c) => corners.push(a, b, c), middle = new THREE.Vector3(0, 0, 1.52);
  rings.forEach((ring, i) => {
    const upper = rings[i + 1];
    for (let n = 0; n < points; n++) {
      const m = (n + 1) % points;
      if (!upper) { face(ring[n], ring[m], middle); continue; }
      if (i % 2 === 0) { face(ring[n], ring[m], upper[n]); face(ring[m], upper[m], upper[n]); } else { face(ring[n], upper[m], upper[n]); face(ring[n], ring[m], upper[m]); }
    }
  });
  const cut = new THREE.BufferGeometry().setFromPoints(corners), shades = [];
  cut.computeVertexNormals();
  // Every facet has its own depth of colour, as in a real stone.
  for (let i = 0; i < corners.length; i += 3) { const c = k.color([random.range(0.5, 0.92), 0.14, random.range(162, 182)]); for (let n = 0; n < 3; n++) shades.push(c.r, c.g, c.b); }
  cut.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  k.room.strength = 1.1;
  const stone = k.shiny([1, 0, 0], { rough: 0.05, metal: 0.1, coat: 1, reflect: 1.1, vertexColors: true, emissive: k.color([0.42, 0.11, 178]), emissiveIntensity: 0.5, side: THREE.DoubleSide });
  k.add(new THREE.Mesh(cut, stone), { at: [0, 0, 0.1] });
  k.glow([0, 0, 0.5], 9.5, [0.75, 0.14, 180], 0.42, { sharp: 1.7, front: true });
  k.after = (ctx) => {
    for (const [point, size] of [[[-0.95, 1.0, 1.35], 74], [[1.25, -0.55, 1.1], 40]]) {
      const [x, y] = k.studio.project(point), s = (size * k.width) / 1920;
      ctx.fillStyle = "#fff"; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.11 : s, a = (i * Math.PI) / 4; ctx.lineTo(x + r * Math.sin(a), y - r * Math.cos(a)); }
      ctx.fill();
    }
  };
  view.tilt = 26; look.key.soft = 0.09; look.vignette = 0.3;
}

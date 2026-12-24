/** The Earth from above the North Pole is a clock: one half already celebrates, the other still waits. */
export default async function cover(k) {
  const { view, look, tone, shape, random } = k;
  k.ground(tone(0.15, 0.07, 285));
  const R = 5.7, middle = [0, -1.95], noon = 14, earth = await k.world(50, 0.05);
  const map = k.chart(k.geo.geoAzimuthalEquidistant().rotate([180 - noon, -90]), { fit: { type: "MultiPoint", coordinates: [[noon + 90, -8], [noon - 90, -8], [noon, -8], [noon + 180, -8]] }, box: [2 * R, 2 * R], at: middle, clip: null });
  const disc = shape.ellipse(R, R, middle, 200), land = map.shape({ type: "MultiPolygon", coordinates: earth.land().geometry.coordinates.filter((part) => !part[0].some(([, lat]) => lat < -56)) }, 0.012);
  // The new year: from the date line westwards to the line of midnight, which points up.
  const late = shape.sector(R + 1, 0, noon - 180, 0, middle);
  k.slab(shape.ellipse(R + 1.05, R + 1.05, middle, 200), { h: 0.35, bevel: 0.12, round: 4, face: k.shiny([0.83, 0.13, 84], { metal: 0.75, rough: 0.3 }) });
  k.slab(shape.ellipse(R + 0.86, R + 0.86, middle, 200), { z: 0.35, h: 0.05, bevel: 0.02, face: tone(0.24, 0.1, 284) });
  k.slab(disc, { z: 0.36, h: 0.09, bevel: 0.02, face: tone(0.31, 0.12, 278) });
  k.slab(shape.combine([["add", disc], ["keep", late]], { box: [-8, -9, 8, 8], res: 60, smooth: 0 }), { z: 0.42, h: 0.07, bevel: 0.02, face: tone(0.52, 0.21, 318) });
  const cut = (kind) => shape.combine([["add", land], ["keep", disc], [kind, late]], { box: [-8, -9, 8, 8], res: 80, smooth: 0, minArea: 0.012 });
  k.slab(cut("cut"), { z: 0.42, h: 0.2, bevel: 0.04, face: tone(0.5, 0.11, 276) });
  k.slab(cut("keep"), { z: 0.46, h: 0.24, bevel: 0.04, face: k.paper([0.9, 0.13, 86], { emissive: k.color([0.9, 0.13, 86]), emissiveIntensity: 0.16 }) });
  // Hours on the rim.
  const gold = k.shiny([0.88, 0.135, 86], { metal: 0.8, rough: 0.24, reflect: 1.15 });
  for (let hour = 0; hour < 12; hour++) { const angle = (hour * 30 * Math.PI) / 180, big = hour % 3 === 0; k.slab(shape.rounded(big ? 0.3 : 0.16, big ? 0.62 : 0.4, 0.05), { z: 0.4, h: 0.16, bevel: 0.04, face: gold, at: [middle[0] + Math.sin(angle) * (R + 0.42), middle[1] + Math.cos(angle) * (R + 0.42), 0], rot: [0, 0, -hour * 30] }); }
  // Both hands on twelve, well almost.
  const hand = (length, wide, angle, z) => k.slab([{ outer: [[-wide * 0.32, -0.95], [wide * 0.32, -0.95], [wide / 2, length * 0.62], [0, length], [-wide / 2, length * 0.62]], holes: [] }], { h: 0.16, bevel: 0.05, round: 2, face: gold, at: [...middle, z], rot: [0, 0, angle] });
  hand(3.5, 0.72, 0, 0.86); hand(5.4, 0.4, 5.5, 1.1);
  k.slab(shape.ellipse(0.46), { h: 0.3, bevel: 0.1, round: 4, face: gold, at: [...middle, 1.2] });
  // Fireworks where the day ends.
  const burst = (x, y, z, size, colour, rays) => { for (let i = 0; i < rays; i++) { const a = (i / rays) * Math.PI * 2 + random() * 0.1, far = size * random.range(0.8, 1.08); for (let s = 0.28; s <= 1; s += 0.09) k.glow([x + Math.cos(a) * far * s, y + Math.sin(a) * far * s - s * s * 0.12 * size, z], 0.1 + s * 0.16, colour, 0.22 + s * 0.7, { sharp: 1.4, front: true }); k.glow([x + Math.cos(a) * far, y + Math.sin(a) * far - 0.12 * size, z], 0.42, [0.97, 0.06, 90], 0.85, { sharp: 2, front: true }); } k.glow([x, y, z], size * 2.4, colour, 0.3, { sharp: 1.7, front: true }); };
  burst(-2.9, 1.95, 2.2, 1.7, [0.84, 0.13, 70], 22); burst(-5.7, -0.35, 2.2, 1.35, [0.8, 0.15, 345], 18); burst(-5.1, 3.6, 1.6, 1.0, [0.86, 0.09, 220], 16);
  view.tilt = 15; view.at = [0, 0.1, 0.4]; view.zoom = 1.0;
  look.key.power = 0.7; look.sky.power = 0.32; look.key.soft = 0.085; look.vignette = 0.28;
}

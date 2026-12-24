/** One big pin in the coast of Greece, evening light, its shadow falling across the land. */
export default async function cover(k) {
  const { shape, tone, accent, view, look } = k;
  const earth = await k.world(10, 0.0004);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([36, 40]).rotate([-23.6, 0]), { fit: { type: "MultiPoint", coordinates: [[20.4, 35.6], [27.4, 40.2]] }, box: [17, 14], clip: [36, 26] });
  k.ground(tone(0.48, 0.115, 235));
  const land = ["GRC", "TUR", "BGR", "MKD", "ALB", "ITA"].flatMap((code) => map.shape(earth.get(code), 0.003));
  const box = [-15, -10, 15, 11];
  [[0.62, tone(0.55, 0.115, 228), 0.1], [0.36, tone(0.64, 0.11, 222), 0.12], [0.16, tone(0.74, 0.095, 215), 0.12]].forEach(([reach, colour, h], i) => {
    k.slab(shape.buffer(land, reach, { box, blur: reach * 0.28, res: 36 }), { z: i * 0.13, h, bevel: 0.015, face: colour });
  });
  k.slab(land, { z: 0.39, h: 0.24, bevel: 0.02, face: accent.sand });
  k.dropPin({ height: 4.6, r: 1.5, lean: 20, material: k.shiny([0.66, 0.2, 38], { rough: 0.3, coat: 0.6 }), at: [0.3, 0.05, 0.62] });
  view.tilt = 40; view.at = [0.5, 0.7, 1.2];
  look.key.from = [-0.62, 0.85, 0.72]; look.key.soft = 0.045; look.key.power = 0.8;
}

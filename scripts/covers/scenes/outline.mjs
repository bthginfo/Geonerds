/** Italy, cut through sheet after sheet of paper down to the light at the bottom. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  const earth = await k.world(50, 0.004);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([38, 45]).rotate([-12.5, 0]), { fit: earth.get("ITA"), box: [10.4, 8.3], at: [0, -0.05], clip: null });
  const italy = map.shape(earth.get("ITA"), 0.012);
  k.ground(tone(0.93, 0.07, 75));
  const box = [-13, -9, 13, 9], layers = 8;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1), hole = i === 0 ? italy : shape.buffer(italy, 0.1 + t * 1.75 * (0.55 + 0.45 * t), { box, blur: 0.03 + t * 0.3, res: 40 });
    k.slab(shape.sheet(hole, 30, 22), { z: 0.12 + i * 0.36, h: 0.13, bevel: 0.018, face: [0.74 - t * 0.42, 0.16 + 0.035 * Math.sin(t * Math.PI), 340 - t * 58] });
  }
  view.fov = 20; view.at = [0, 0, 1.4]; look.key.from = [-0.6, 0.75, 1.25]; look.key.soft = 0.06; look.vignette = 0.22;
}

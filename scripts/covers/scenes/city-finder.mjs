/** Mexico with its cities as pegs, tall for many people; a ring marks the one that is asked for. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.55, 0.115));
  const earth = await k.world(50, 0.004), projection = k.geo.geoConicEqualArea().parallels([18, 30]).rotate([102.4, 0]);
  const map = k.chart(projection, { fit: earth.get("MEX"), box: [15.2, 9.9], at: [0.3, 0.1], clip: [36, 26] });
  const mexico = map.shape(earth.get("MEX"), 0.004), neighbours = ["USA", "GTM", "BLZ", "HND", "SLV", "CUB", "NIC"].flatMap((code) => map.shape(earth.get(code), 0.01));
  const box = [-15, -11, 15, 11];
  k.slab(shape.buffer([...mexico, ...neighbours], 0.55, { box, blur: 0.16, res: 34 }), { h: 0.12, bevel: 0.015, face: tone(0.63, 0.11) });
  k.slab(shape.buffer([...mexico, ...neighbours], 0.24, { box, blur: 0.06, res: 40 }), { z: 0.12, h: 0.12, bevel: 0.015, face: tone(0.72, 0.09) });
  k.slab(neighbours, { z: 0.24, h: 0.1, bevel: 0.02, face: tone(0.82, 0.055) });
  k.slab(mexico, { z: 0.24, h: 0.42, bevel: 0.035, round: 2, face: [0.965, 0.02, 90] });
  const { countries } = await k.json("/src/data/country-cities.json");
  const cities = [...countries.MEX].sort((a, b) => b.p - a.p);
  cities.forEach((city, i) => {
    const [x, y] = map.at(city.lo, city.la), big = Math.sqrt(city.p / 2.2e7), r = 0.085 + big * 0.2;
    const colour = i === 0 ? accent.coral : i < 9 ? tone(0.5, 0.13, 232) : tone(0.62, 0.115, 215);
    k.rod(r, 0.2 + big * 1.5, k.paper(colour), { at: [x, y, 0.66] });
  });
  const [mx, my] = map.at(cities[0].lo, cities[0].la);
  for (const [radius, wide, colour] of [[0.82, 0.17, accent.coral], [1.32, 0.09, accent.coral]]) k.slab(shape.annulus(radius, radius - wide, [mx, my]), { z: 0.68, h: 0.08, bevel: 0.02, face: colour });
  k.dropPin({ height: 2.5, r: 0.84, lean: 24, material: k.shiny(accent.coral, { rough: 0.3, coat: 0.5 }), at: [mx, my, 2.3] });
  view.tilt = 30; view.at = [0.2, 0.15, 0.4]; view.zoom = 1.02; look.key.soft = 0.08; look.key.from = [-0.8, 0.55, 0.95];
}

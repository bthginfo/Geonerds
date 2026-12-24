/** Greenland at its true size on Africa; the dashes show how large world maps draw it. */
export default async function cover(k) {
  const { view, look, tone, shape } = k;
  k.ground(tone(0.78, 0.095));
  const earth = await k.world(50, 0.03), africa = [...earth.countries.keys()].filter((code) => AFRICA.includes(code));
  const equal = k.geo.geoAzimuthalEqualArea().rotate([-18, -3]), whole = earth.join(africa);
  const map = k.chart(equal, { fit: whole, box: [13, 8.9], at: [-0.5, -0.05], clip: null }), scale = equal.scale();
  const body = shape.largest(map.shape(whole, 0.01), 3);
  k.slab(shape.buffer(body, 0.5, { blur: 0.14, res: 36 }), { h: 0.1, bevel: 0.015, face: tone(0.84, 0.075) });
  k.slab(shape.buffer(body, 0.22, { blur: 0.06, res: 40 }), { z: 0.1, h: 0.1, bevel: 0.015, face: tone(0.9, 0.05) });
  k.slab(body, { z: 0.2, h: 0.5, bevel: 0.05, round: 2, face: [0.66, 0.15, 158] });
  const draw = (projection, sized) => { const one = k.chart(projection, { fit: earth.get("GRL"), box: [4, 4], clip: null }); return shape.centre(shape.scale(shape.largest(one.shape(earth.get("GRL"), 0.001), 1), sized / projection.scale())); };
  const real = draw(k.geo.geoAzimuthalEqualArea().rotate([41, -72]), scale), swollen = draw(k.geo.geoMercator().rotate([41, 0]), scale);
  const at = [0.15, 0.3];
  const outline = shape.simplify(shape.buffer(swollen, 0.05, { res: 40, blur: 0.12 })[0].outer, 0.01).map(([x, y]) => [x + at[0] - 0.2, y + at[1] - 0.25]);
  const steps = shape.walk([...outline, outline[0]], 0.44);
  k.slab([{ outer: outline, holes: [] }], { z: 0.2, h: 0.05, bevel: 0.01, face: tone(0.955, 0.03) });
  for (const { at: spot, angle } of steps) k.slab(shape.rounded(0.3, 0.14, 0.07), { h: 0.09, bevel: 0.02, face: [0.99, 0.004, 90], at: [...spot, body.some(({ outer }) => shape.inside(spot, outer)) ? 0.7 : 0.25], rot: [0, 0, angle], cast: false });
  k.slab(shape.move(shape.buffer(real, 0, { res: 90 }), ...at), { z: 1.45, h: 0.42, bevel: 0.06, round: 3, face: [0.985, 0.006, 200] });
  view.tilt = 17; view.at = [0.05, 0.05, 0.4]; view.zoom = 1.17; look.key.soft = 0.07; look.key.from = [-0.75, 0.75, 0.95];
}
const AFRICA = "DZA AGO BEN BWA BFA BDI CMR CAF TCD COD COG CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GIN GNB KEN LSO LBR LBY MWI MLI MRT MAR MOZ NAM NER NGA RWA SEN SLE SOM ZAF SSD SDN TZA TGO TUN UGA ZMB ZWE ESH Somaliland".split(" ");

/** Europe in paper; France has been tapped, rises and shows its flag. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  k.ground(tone(0.5, 0.135));
  const earth = await k.world(50, 0.006);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([38, 58]).rotate([-4, 0]), { fit: { type: "MultiPoint", coordinates: [[-9, 36.5], [21, 36.5], [-9, 59], [19, 58]] }, box: [19, 13.2], at: [0, -0.1], clip: [34, 26] });
  const all = [...earth.countries].filter(([code]) => code !== "ATA").map(([code, object]) => [code, map.shape(object, 0.004)]).filter(([, parts]) => parts.length);
  const land = all.flatMap(([, parts]) => parts);
  k.slab(shape.buffer(land, 0.42, { box: [-15, -11, 15, 11], blur: 0.12, res: 34 }), { h: 0.1, bevel: 0.015, face: tone(0.6, 0.125) });
  k.slab(shape.buffer(land, 0.19, { box: [-15, -11, 15, 11], blur: 0.05, res: 40 }), { z: 0.1, h: 0.1, bevel: 0.015, face: tone(0.7, 0.1) });
  const greens = [[0.93, 0.035, 95], [0.9, 0.05, 90], [0.955, 0.025, 95], [0.88, 0.045, 80]];
  all.forEach(([code, parts], i) => { if (code !== "FRA") k.slab(parts, { z: 0.2, h: 0.22, bevel: 0.03, inset: 0.012, face: greens[(i * 5) % 4] }); });
  const france = map.shape(earth.get("FRA"), 0.02).filter(({ outer }) => outer.every(([x, y]) => Math.abs(x) < 9 && Math.abs(y) < 9)), main = shape.largest(france, 1), [x0, y0, x1, y1] = shape.bounds(main);
  const middle = [(x0 + x1) / 2, (y0 + y1) / 2];
  k.slab(shape.buffer(main, 0, { res: 60 }), { z: 0.2, h: 0.04, bevel: 0, face: tone(0.42, 0.13) });
  // Rings of the tap, spreading on the map.
  for (const [r, wide, power] of [[3.25, 0.2, 1], [4.15, 0.13, 0.72], [5.0, 0.08, 0.5]]) {
    const ring = k.add(new THREE.Mesh(new THREE.RingGeometry(r - wide / 2, r + wide / 2, 160), k.lamp([1, 0, 0], 1, { transparent: true, opacity: power, depthWrite: false })), { at: [middle[0], middle[1], 0.47], cast: false });
    ring.renderOrder = 2;
  }
  const lifted = k.group({ at: [middle[0] - 0.05, middle[1] + 0.35, 1.7], rot: [7, 5, 2], size: 1.12 });
  await (async () => {
    const flag = await k.flag("fr", { px: 1400 }), own = shape.move(main, -middle[0], -middle[1]);
    k.slab(own, { h: 0.34, bevel: 0.05, round: 2, map: flag, box: shape.bounds(own), side: accent.paper, parent: lifted });
  })();
  view.tilt = 22; view.at = [middle[0] - 0.12, middle[1] + 0.1, 0]; look.key.soft = 0.085;
}

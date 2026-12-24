/** Five countries line up by size, true to scale, in front of a measuring wall; the third is just being put in its place. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  const earth = await k.world(50, 0.012), perKilometre = 0.0046;
  k.ground(tone(0.5, 0.15));
  // The wall with its marks.
  k.stand(shape.rounded(60, 40, 1), { at: [0, 2.6, 6], h: 0.2, bevel: 0, face: tone(0.77, 0.105) });
  for (let i = 0; i < 12; i++) k.stand(shape.rounded(40, i % 4 === 0 ? 0.1 : 0.045, 0.02), { at: [0, 2.4, 0.95 + i * 0.86], h: 0.03, bevel: 0.008, face: tone(i % 4 === 0 ? 0.95 : 0.88, 0.05) });
  // The shelf with a groove for each.
  const shelf = 0.95;
  k.slab(shape.rounded(15.2, 2.7, 0.3, [0, 0.35]), { h: shelf, bevel: 0.1, round: 4, face: tone(0.37, 0.165, 262) });
  const row = [["IRL", "ie", 53.4, -8.1], ["PRT", "pt", 39.6, -8], ["GHA", "gh", 7.9, -1.1, 1.5], ["DEU", "de", 51.1, 10.4], ["MDG", "mg", -18.8, 46.9]], gap = 0.55;
  const boards = row.map(([code, flag, lat, lon, cover]) => {
    const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([-lon, -lat]), { fit: { type: "MultiPoint", coordinates: [[lon - 1, lat], [lon + 1, lat]] }, box: [2 * 111.2 * Math.cos((lat * Math.PI) / 180) * perKilometre, 100], clip: null });
    const body = shape.buffer(shape.largest(map.shape(earth.get(code), 0.002), 1), 0, { res: 110 }), [x0, y0, x1, y1] = shape.bounds(body);
    return { flag, cover, wide: x1 - x0, high: y1 - y0, body: shape.move(body, -(x0 + x1) / 2, -y0) };
  });
  const arms = (picture) => (ctx, w, h) => {
    const { naturalWidth: pw, naturalHeight: ph } = picture, middle = 0.4 * w;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture, 0, 0, pw * 0.05, ph * 0.1, 0, 0, middle, h); ctx.drawImage(picture, pw * 0.9, 0, pw * 0.05, ph * 0.1, middle, 0, w - middle, h);
    const side = w * 0.86, part = ph * 0.54;
    ctx.drawImage(picture, 0.4 * pw - part / 2, ph / 2 - part / 2, part, part, middle - side / 2, h * 0.5 - side / 2, side, side);
  };
  let x = -(boards.reduce((sum, { wide }) => sum + wide, 0) + gap * (boards.length - 1)) / 2;
  for (const [i, { flag, cover, wide, high, body }] of boards.entries()) {
    const at = x + wide / 2, lifted = i === 2;
    x += wide + gap;
    k.slab(shape.rounded(Math.max(1, wide * 0.86), 0.62, 0.2, [at, 0]), { z: shelf, h: 0.012, bevel: 0, face: tone(0.24, 0.12, 266), cast: false });
    for (let n = 0; n <= i; n++) k.stand(shape.ellipse(0.105), { at: [at + (n - i / 2) * 0.33, -1.02, shelf / 2], h: 0.02, bevel: 0, face: k.lamp([0.97, 0.03, 230], 0.95) });
    // Portugal is too narrow for its flag: the arms keep their round shape on the seam of the two colours.
    const print = await k.flag(flag, flag === "pt" ? { px: 600, ratio: wide / high, wear: arms(await k.image("/public/flags-true/pt.svg")) } : { px: 1200 }), box = shape.bounds(body);
    const material = new THREE.MeshLambertMaterial({ map: print, emissive: new THREE.Color(0.26, 0.26, 0.26), emissiveMap: print });
    if (lifted) {
      for (const { at: [px, py], angle } of shape.walk(shape.buffer(body, 0.03, { res: 60, smooth: 0.05 })[0].outer, 0.34)) k.stand(shape.turn(shape.rounded(0.19, 0.075, 0.03), (angle * 180) / Math.PI), { at: [at + px, 0, shelf + py], h: 0.05, bevel: 0, face: k.lamp([0.99, 0.01, 230], 1) });
      k.stand(shape.move(body, 0, -high / 2), { at: [at + 0.12, -0.95, shelf + high / 2 + 1.75], h: 0.42, bevel: 0.05, round: 2, map: material, box: [box[0], -high / 2, box[2], high / 2], cover, side: accent.paper, rot: [0, 0, 7] });
      // It comes down on a cord, like scenery in a paper theatre.
      const hook = [at - 0.02, -0.76, shelf + high + 1.68];
      k.rod(0.035, 9, accent.paper, { at: hook }); k.ball(0.13, k.shiny([0.84, 0.14, 84], { metal: 0.8, rough: 0.25 }), { at: hook });
    } else k.stand(body, { at: [at, 0.2, shelf - 0.03], h: 0.42, bevel: 0.05, round: 2, map: material, box, cover, side: accent.paper });
  }
  view.tilt = 79; view.turn = 5; view.at = [0.15, 0, 3.85]; view.fov = 24; view.zoom = 1.12;
  look.key.from = [-0.72, -0.8, 1.0]; look.key.soft = 0.085; look.sky.axis = [0, -0.75, 0.6];
}

/** A globe without borders and five pins in it; dashes measure how far the red one is from its target. */
export default async function cover(k) {
  const { view, look, tone, accent, shape, THREE } = k;
  k.add(new THREE.Mesh(new THREE.PlaneGeometry(90, 70), k.paper(tone(0.4, 0.16))), { at: [0, 0, -8], cast: false });
  const rotate = [-31, -21, 8], r = 6.6;
  const globe = await k.globe({ r, rotate, sea: tone(0.6, 0.14, 256), land: [0.95, 0.022, 90], lines: tone(0.66, 0.125, 255), detail: 50, smooth: 0.05, lift: 0.014, at: [-0.2, -2.0, -1.2] });
  const over = globe.userData.over, colours = [accent.sun, accent.leaf, [0.78, 0.13, 215], [0.74, 0.17, 330], [0.63, 0.23, 27]];
  const pins = [[2.3, 48.8], [51.4, 35.7], [-3, 16.8], [30, 27], [77.2, 13]], goal = [51, 9];
  pins.forEach(([lon, lat], i) => {
    const pin = k.needlePin({ height: i === 4 ? 2.1 : 1.7, r: i === 4 ? 0.62 : 0.5, material: k.shiny(colours[i], { rough: 0.22, coat: 0.7, reflect: 0.6 }), parent: globe, at: over(lon, lat, 0.04) });
    k.upright(pin, new THREE.Vector3(...over(lon, lat)).normalize().add(new THREE.Vector3(-0.1, 0.35, -0.1)).toArray());
  });
  const way = k.geo.geoInterpolate(pins[4], goal), count = 8;
  const lay = (polygons, at, height, colour, towards) => {
    const piece = k.slab(polygons, { h: 0.06, bevel: 0.012, face: colour, parent: globe, at: over(...at, height) });
    k.upright(piece, over(...at));
    if (towards) { globe.updateMatrixWorld(true); const local = piece.worldToLocal(globe.localToWorld(new THREE.Vector3(...over(...towards, height)))); piece.rotateZ(Math.atan2(local.y, local.x)); }
  };
  for (let i = 1; i < count - 1; i++) lay(shape.rounded(0.42, 0.17, 0.085), way(i / count), 0.11, [0.99, 0.004, 90], way((i + 0.3) / count));
  lay(shape.annulus(0.78, 0.56), goal, 0.11, colours[4]); lay(shape.ellipse(0.27), goal, 0.11, colours[4]);
  look.reach = 12; look.key.from = [-0.75, 0.7, 0.95]; look.key.soft = 0.09; view.at = [0.3, 0.15, 3]; view.fov = 26;
}

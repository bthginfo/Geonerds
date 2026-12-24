/** The Amazon and its tributaries, carved through sheets of paper down to shining water. */
export default async function cover(k) {
  const { look, view, shape, THREE } = k;
  const { rivers } = await k.json("/scripts/covers/data/amazon.json");
  const earth = await k.world(50, 0.004);
  const map = k.chart(k.geo.geoAzimuthalEqualArea().rotate([62.5, 5.2]), { fit: { type: "MultiPoint", coordinates: [[-78.4, -5.2], [-44.8, -5.2], [-62.5, 4.8], [-62.5, -15.4]] }, box: [17.6, 11.4], at: [0, 0.1], clip: [40, 30] });
  const ocean = map.shape(earth.land(), 0.01), box = [-12, -8.5, 12, 8.5];
  const lines = rivers.filter(([rank]) => rank < 9).map(([rank, line]) => ({ width: [0, 0.46, 0.38, 0.31, 0.25, 0.2, 0.17, 0.13, 0.1, 0.08][rank], line: map.line({ type: "LineString", coordinates: line }).flat() }));
  k.ground(k.lamp([0.8, 0.14, 215], 1.05));
  // How far each sheet stays back from the water.
  const sheets = [[0, [0.72, 0.13, 168]], [0.1, [0.62, 0.13, 163]], [0.22, [0.52, 0.12, 160]], [0.42, [0.44, 0.105, 162]]];
  sheets.forEach(([back, colour], i) => {
    const water = shape.trace(box, (ctx) => {
      ctx.fillStyle = ctx.strokeStyle = "#000";
      for (const { width, line } of lines) { ctx.beginPath(); line.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.lineWidth = width + back * 2 * (0.45 + width * 1.5); ctx.stroke(); }
      // The sea: everything that is not land.
      ctx.save(); ctx.beginPath(); ctx.rect(-14, -10, 28, 20);
      for (const { outer, holes } of ocean) for (const ring of [outer, ...holes]) { ring.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
      ctx.fill("evenodd"); ctx.lineWidth = back * 2; if (back) { shape.paint(ctx, ocean); ctx.stroke(); } ctx.restore();
    }, { res: 62, blur: 0.015 + back * 0.12, smooth: 1, minArea: 0.012 });
    const cut = shape.combine([["add", [{ outer: [[-11.9, -8.4], [11.9, -8.4], [11.9, 8.4], [-11.9, 8.4]], holes: [] }]], ["cut", water]], { box, res: 62, smooth: 0 });
    k.slab(cut, { z: 0.04 + i * 0.17, h: 0.12, bevel: 0.02, face: colour });
  });
  for (const { width, line } of lines) if (width > 0.2) for (const { at } of shape.walk(line, 0.55)) k.glow([at[0], at[1], 0.35], 1.1 + width * 3.4, [0.8, 0.13, 215], 0.055, { sharp: 1.8, front: true });
  // A folded paper boat under way on the main stream.
  const boat = k.group({ at: [0.35, 0.95, 1.05], rot: [-52, 0, 10], size: 1.62 });
  const bow = [1.3, 0, 0.62], stern = [-1.3, 0, 0.62], keel = [[0.62, 0, 0], [-0.62, 0, 0]], top = [0, 0, 1.22], faces = [];
  for (const side of [-1, 1]) {
    const rim = [0, side * 0.46, 0.44], foot = [0, side * 0.2, 0.3];
    faces.push([bow, rim, keel[0]], [rim, keel[1], keel[0]], [stern, keel[1], rim], [[-0.66, 0, 0.4], foot, top], [foot, [0.66, 0, 0.4], top]);
  }
  const fold = new THREE.BufferGeometry(); fold.setAttribute("position", new THREE.Float32BufferAttribute(faces.flat(2), 3)); fold.computeVertexNormals();
  k.add(new THREE.Mesh(fold, k.paper([0.99, 0.004, 90], { side: THREE.DoubleSide, emissive: k.color([0.95, 0.01, 200]), emissiveIntensity: 0.36 })), { parent: boat });
  look.key.from = [-0.7, 0.8, 1.15]; look.key.soft = 0.05; look.vignette = 0.24; view.at = [0, 0.5, 0.9]; view.zoom = 1.05; view.fov = 20;
}

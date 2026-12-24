/** Three bands cross three others; where two clues meet lies a flag that fits both. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  k.ground(tone(0.3, 0.12));
  const pitch = 2.9, wide = 2.42, amp = 0.2, cloth = k.group({ rot: [0, 0, 45] });
  const strip = (colour, offset, upright, phase) => {
    const geometry = new THREE.BoxGeometry(wide, 30, 0.13, 1, 300, 1), position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) + amp * Math.cos((position.getY(i) / pitch) * Math.PI + phase));
    geometry.computeVertexNormals();
    const mesh = k.add(new THREE.Mesh(geometry, k.paper(colour)), { parent: cloth, at: upright ? [offset, 0, 0.45] : [0, offset, 0.45], rot: [0, 0, upright ? 0 : 90] });
    return mesh;
  };
  [tone(0.68, 0.15, 285), tone(0.58, 0.19, 275), tone(0.76, 0.11, 262)].forEach((colour, i) => strip(colour, (i - 1) * pitch, true, i % 2 ? Math.PI : 0));
  [accent.sun, accent.coral, [0.8, 0.13, 55]].forEach((colour, i) => strip(colour, (1 - i) * pitch, false, i % 2 ? 0 : Math.PI));
  const flags = [["br", "jp", "jm"], ["ke", null, "gr"], ["mx", "se", "in"]];
  for (const [y, row] of flags.entries()) for (const [x, code] of row.entries()) {
    const holder = k.group({ parent: cloth, at: [(x - 1) * pitch, (1 - y) * pitch, 0.76] });
    if (code) await k.flagCard(code, { ratio: 1.42, w: 2.02, r: 0.16, h: 0.2, px: 720, parent: holder, rot: [0, 0, -45] });
    else k.slab(shape.rounded(2.02, 1.42, 0.16), { h: 0.02, bevel: 0, face: k.paper([1, 0, 0], { transparent: true, opacity: 0.35, depthWrite: false }), parent: holder, rot: [0, 0, -45], cast: false });
  }
  const loose = k.group({ at: [0.12, 0.42, 2.15], rot: [8, -9, 7], size: 1.3 });
  await k.flagCard("za", { ratio: 1.42, w: 2.02, r: 0.16, h: 0.2, px: 900, parent: loose });
  view.tilt = 33; view.at = [0, 0.05, 0.4]; view.zoom = 1.02; look.key.soft = 0.085;
}

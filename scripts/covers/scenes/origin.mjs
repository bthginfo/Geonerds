/** A well-travelled suitcase: every sticker comes from another country. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, THREE } = k;
  k.ground(tone(0.86, 0.08, 350));
  const bag = k.group({ rot: [0, 0, -9], at: [0.2, -0.75, 0] }), shell = k.shiny(tone(0.6, 0.19, 4), { rough: 0.42, reflect: 0.35, coat: 0.25 }), dark = [0.3, 0.05, 350], metal = k.shiny([0.88, 0.01, 60], { metal: 0.85, rough: 0.3 });
  k.slab(shape.rounded(13.4, 8.9, 1.05), { h: 1.05, bevel: 0.3, round: 6, face: shell, parent: bag });
  k.slab(shape.rounded(13.5, 9.0, 1.1), { z: 1.05, h: 0.16, bevel: 0.05, face: dark, parent: bag });
  k.slab(shape.rounded(13.4, 8.9, 1.05), { z: 1.2, h: 1.1, bevel: 0.36, round: 7, face: shell, parent: bag });
  for (let i = -3; i <= 3; i++) k.slab(shape.rounded(0.42, 7.7, 0.21, [i * 1.75, 0]), { z: 2.22, h: 0.17, bevel: 0.08, round: 4, face: shell, parent: bag });
  // Handle and wheels.
  k.tube([[-1.75, 4.35, 1.2], [-1.7, 5.15, 1.2], [-1.2, 5.55, 1.2], [1.2, 5.55, 1.2], [1.7, 5.15, 1.2], [1.75, 4.35, 1.2]], 0.24, dark, { parent: bag });
  for (const x of [-1.75, 1.75]) k.slab(shape.rounded(0.8, 0.5, 0.12, [x, 4.48]), { z: 0.8, h: 0.85, bevel: 0.08, face: metal, parent: bag });
  const draw = (symbol) => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 320; const ctx = canvas.getContext("2d"); ctx.font = "240px 'Noto Color Emoji'"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(symbol, 160, 172); return canvas; };
  const sticker = (symbol, size, at, turn, z = 2.4) => {
    const picture = draw(symbol), stamp = (ctx, dx = 0, dy = 0) => { ctx.save(); ctx.translate(dx, dy); ctx.scale(1, -1); ctx.drawImage(picture, -0.5, -0.5, 1, 1); ctx.restore(); };
    const rim = shape.trace([-0.7, -0.7, 0.7, 0.7], (ctx) => { for (let i = 0; i < 28; i++) stamp(ctx, 0.05 * Math.cos((i / 28) * Math.PI * 2), 0.05 * Math.sin((i / 28) * Math.PI * 2)); stamp(ctx); }, { res: 220, blur: 0.012, minArea: 0.02, smooth: 1 }).map(({ outer }) => ({ outer, holes: [] }));
    const holder = k.group({ parent: bag, at: [...at, z], rot: [0, 0, turn], size });
    k.slab(rim, { h: 0.016, bevel: 0.005, face: accent.paper, parent: holder });
    const map = k.texture(640, 640, (ctx) => { ctx.imageSmoothingQuality = "high"; ctx.drawImage(picture, 0, 0, 640, 640); });
    k.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false })), { at: [0, 0, 0.0185], parent: holder, cast: false });
  };
  sticker("🦘", 4.7, [-1.2, 0.35], 9);
  sticker("🥐", 3.4, [2.75, 1.75], -14);
  sticker("🍣", 3.1, [2.35, -1.75], 10);
  sticker("🐼", 3.2, [-4.75, 1.95], -10);
  sticker("🎸", 3.6, [-4.35, -1.85], 14);
  sticker("🌮", 2.7, [5.45, -0.15], 12);
  sticker("☕", 2.3, [5.35, 2.95], 8);
  sticker("🪆", 2.6, [5.0, -3.0], -8);
  sticker("🧀", 2.4, [-1.05, -3.1], -12);
  sticker("🏏", 2.3, [0.15, 3.35], 0);
  view.tilt = 17; view.at = [0, 0.15, 1.8]; view.zoom = 1.12; look.key.soft = 0.085;
}

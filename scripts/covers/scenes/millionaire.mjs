/** The brightest globe in the room, with glasses and a doctor's cap, on a stage in the spotlight. */
export default async function cover(k) {
  const { view, look, tone, shape, accent, random, THREE } = k;
  const V = (values) => new THREE.Vector3(...values), night = tone(0.17, 0.085, 284);
  k.scene.background = k.color(night); k.ground(tone(0.2, 0.1, 288));
  k.room.dark = true;
  // Curtain of light.
  k.beams((ctx) => {
    for (const [x, aim, wide, colour] of [[-9.5, -1.6, 2.3, [0.62, 0.2, 300]], [9.5, 1.6, 2.3, [0.6, 0.18, 262]], [-4.6, 1.2, 1.7, [0.72, 0.15, 325]], [4.6, -1.2, 1.7, [0.7, 0.13, 240]], [0, 0, 3.1, [0.85, 0.11, 85]]]) {
      const fade = ctx.createLinearGradient(x, 9.5, aim, 1.2); fade.addColorStop(0, k.css(colour, 0.75)); fade.addColorStop(0.75, k.css(colour, 0.22)); fade.addColorStop(1, k.css(colour, 0));
      ctx.fillStyle = fade; ctx.beginPath(); ctx.moveTo(x - 0.25, 9.8); ctx.lineTo(x + 0.25, 9.8); ctx.lineTo(aim + wide, 0.8); ctx.lineTo(aim - wide, 0.8); ctx.fill();
    }
  }, { y: 4.5, at: [0, 3.5], area: [26, 16], blur: 0.12, power: 0.85 });
  for (let row = 0; row < 3; row++) for (let i = -9; i <= 9; i++) k.glow([i * 1.15 + (row % 2) * 0.57, 7, 1.1 + row * 1.0], 0.5, tone(0.72, 0.17, 296 + row * 14), 0.34, { sharp: 1.4 });
  // Three round steps with lights in their edges.
  for (const [i, r] of [6.2, 4.75, 3.35].entries()) {
    const low = i * 0.62;
    k.slab(shape.ellipse(r, r, [0, 0], 160), { z: low, h: 0.62, bevel: 0.06, round: 3, face: tone(0.4 + i * 0.05, 0.17, 288) });
    k.lathe([[r + 0.03, low + 0.2], [r + 0.03, low + 0.4]], k.lamp([0.9, 0.13, 84], 1.25), { sides: 200 });
    for (let a = -160; a <= -20; a += 20) k.glow([r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180), low + 0.3], 1.5, [0.8, 0.14, 72], 0.1, { front: true });
  }
  // The globe.
  const r = 2.45, head = k.group({ at: [0, 0, 1.8 + r * 0.98], rot: [0, 4, 0] });
  await k.globe({ r, rotate: [72, -14, 0], sea: k.shiny([0.6, 0.17, 252], { rough: 0.35, reflect: 0.5, coat: 0.3 }), land: [0.8, 0.17, 145], detail: 110, lift: 0.02, rot: [90, 0, 0], parent: head });
  const pin = (object, azimuth, elevation, reach = 1, roll = 0) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180, n = V([Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]), right = new THREE.Vector3().crossVectors(V([0, 0, 1]), n).normalize(), up = new THREE.Vector3().crossVectors(n, right); object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n)); object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(V([0, 0, 1]), (roll * Math.PI) / 180)); object.position.copy(n.multiplyScalar(r * reach)); head.add(object); };
  const white = k.paper([0.985, 0.005, 90], { emissive: k.color([0.985, 0.005, 90]), emissiveIntensity: 0.18 }), black = k.shiny([0.17, 0.02, 280], { rough: 0.18, coat: 0.7, reflect: 1.1 });
  for (const d of [-24, 24]) {
    const eye = k.group(); k.ball(0.55, white, { parent: eye, size: [0.88, 1, 0.42] }); k.ball(0.27, k.shiny([0.2, 0.03, 270], { rough: 0.12, reflect: 0.9 }), { parent: eye, at: [0.08, 0.1, 0.17], size: [0.95, 1.1, 0.4] }); k.ball(0.075, k.lamp([1, 0, 0], 1), { parent: eye, at: [-0.02, 0.24, 0.29] }); pin(eye, -90 + d, 2, 0.985);
    const rim = k.group(); k.slab(shape.combine([["add", shape.rounded(1.86, 1.62, 0.52)], ["cut", shape.rounded(1.4, 1.16, 0.32)]], { res: 110 }), { h: 0.2, bevel: 0.07, round: 4, face: black, parent: rim }); pin(rim, -90 + d, 3, 1.085);
    const temple = k.slab(shape.rounded(1.5, 0.24, 0.08), { h: 0.12, bevel: 0.03, face: black }); pin(temple, d < 0 ? -152 : -28, 6, 1.05);
  }
  const bridge = k.slab(shape.rounded(0.62, 0.24, 0.1), { h: 0.18, bevel: 0.06, round: 3, face: black }); pin(bridge, -90, 9, 1.115);
  const smile = Array.from({ length: 17 }, (_, i) => { const a = ((-90 - 17 + i * 2.1) * Math.PI) / 180, e = ((-25 - 5.5 * Math.cos(((i - 8) / 8) * 1.45)) * Math.PI) / 180; return [r * 1.02 * Math.cos(e) * Math.cos(a), r * 1.02 * Math.cos(e) * Math.sin(a), r * 1.02 * Math.sin(e)]; });
  k.tube(smile, 0.065, [0.22, 0.05, 270], { parent: head, steps: 60 });
  // The cap.
  const cap = k.group({ parent: head, at: [0, 0.05, r * 0.86], rot: [-6, -9, 24] }), cloth = tone(0.3, 0.12, 286);
  k.rod(1.4, 0.72, cloth, { top: 1.3, parent: cap }); k.slab(shape.rounded(3.85, 3.85, 0.1), { z: 0.72, h: 0.15, bevel: 0.04, face: tone(0.36, 0.14, 286), parent: cap });
  k.rod(0.15, 0.1, accent.sun, { parent: cap, at: [0, 0, 0.87] });
  k.tube([[0, 0, 0.95], [0.9, -0.95, 0.94], [1.83, -1.83, 0.9], [1.95, -1.96, 0.55], [1.95, -1.96, 0.0]], 0.05, accent.sun, { parent: cap, steps: 60 }); k.rod(0.17, 0.62, accent.sun, { top: 0.09, parent: cap, at: [1.95, -1.96, -0.6] });
  for (let i = 0; i < 26; i++) k.glow([random.range(-7.6, 7.6), random.range(1, 4), random.range(0.6, 7.8)], random.range(0.12, 0.3), [0.92, 0.1, 88], random.range(0.4, 0.95), { sharp: 1.6 });
  view.tilt = 79; view.at = [0.1, 0, 3.72]; view.fov = 26; view.zoom = 1.22;
  look.key.from = [-0.55, -0.75, 1.25]; look.key.soft = 0.07; look.key.tint = [0.98, 0.05, 85]; look.sky.axis = [0, -0.7, 0.8]; look.sky.power = 0.26; look.sky.tint = tone(0.85, 0.08, 290); look.reach = 11; look.centre = [0, 0, 3]; look.vignette = 0.32;
}

/** Evening travels round a paper Earth: where it has arrived, the lanterns burn. Below left there is room for a title. */
export default async function cover(k) {
  const { THREE, view, look, tone, shape, random, scene } = k;
  const V = (...p) => new THREE.Vector3(...p), AMBER = [0.8, 0.17, 66];
  scene.background = k.color(tone(0.17, 0.05, 225));

  // The Earth, seen from below the equator. The sun is just setting on the Nile, and in India it is long dark.
  const R = 9.4, middle = [-0.9, -10.05, 0], rotate = [-52, 25, 0], home = [76, 29], nile = [33, 27];
  const over = (lon, lat, height = 0) => V(...k.onGlobe(rotate, R + height, lon, lat)), at = (p) => p.clone().add(V(...middle));
  /** The ground at a place: up, north and east. */
  const spot = (lon, lat) => { const up = over(lon, lat).normalize(), pole = over(0, 90).normalize(), north = pole.addScaledVector(up, -pole.dot(up)).normalize(); return { up, north, east: V().crossVectors(north, up) }; };
  const dusk = spot(...nile), lean = (13 * Math.PI) / 180, sun = V().crossVectors(dusk.north.multiplyScalar(Math.cos(lean)).addScaledVector(dusk.east, -Math.sin(lean)), dusk.up).normalize().negate();
  /** Paper in two colours, one for the day and one for the night, with the glowing line between them. */
  const evening = (day, night, glow) => {
    const material = k.paper(day);
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uSun: { value: sun }, uNight: { value: k.color(night) }, uGlow: { value: k.color([0.72, 0.18, 52]).clone().multiplyScalar(glow) }, uLine: { value: k.color([0.9, 0.13, 82]).clone().multiplyScalar(1.3) } });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOut;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOut = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vOut; uniform vec3 uSun, uNight, uGlow, uLine;")
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat high = dot(normalize(vOut), uSun); diffuseColor.rgb = mix(uNight, diffuseColor.rgb, smoothstep(-.002, .002, high));")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uGlow * (exp(-max(high, 0.) * 7.) * step(0., high) * .45 + exp(-abs(high) * 34.) * .65) + uLine * smoothstep(.0072, .0052, abs(high));");
    };
    return material;
  };
  await k.globe({ r: R, rotate, at: middle, detail: 50, smooth: 0.03, lift: 0.011, sea: evening(tone(0.52, 0.1, 215), tone(0.2, 0.065, 240), 0.6), land: evening([0.78, 0.09, 80], tone(0.43, 0.08, 228), 0.7) });

  // Sky.
  k.beams((ctx) => { const [x, y] = middle, air = ctx.createRadialGradient(x, y, R, x, y, R + 5); air.addColorStop(0, k.css(tone(0.72, 0.13, 210), 0.95)); air.addColorStop(0.16, k.css(tone(0.5, 0.12, 215), 0.5)); air.addColorStop(1, k.css(tone(0.3, 0.08, 225), 0)); ctx.fillStyle = air; ctx.fillRect(-14, -10, 28, 20); }, { y: 0, area: [28, 20] }).rotation.set(0, 0, 0);
  for (let i = 0; i < 64; i++) { const x = random.range(-9, 9), y = random.range(-0.5, 5.4), size = random.range(0.08, 0.2), power = random.range(0.3, 0.9); if (Math.hypot(x + 5.1, y - 3.25) > 1.7) k.glow([x, y, -2], size, [0.97, 0.03, 220], power, { sharp: 1.5 }); }
  k.slab(shape.combine([["add", shape.ellipse(1, 1, [-5.3, 3.1])], ["cut", shape.ellipse(0.9, 0.9, [-4.86, 3.38])]], { res: 110 }), { z: -3, h: 0.1, bevel: 0.03, face: k.lamp([0.96, 0.06, 92], 1.02) });
  k.glow([-6.1, 2.75, -3.4], 5.4, [0.85, 0.08, 95], 0.2);

  // The fanous has the outline of the one in the game.
  const brass = k.shiny([0.74, 0.135, 68], { metal: 0.85, rough: 0.34, flatShading: true });
  const COLOURS = { amber: [0.78, 0.17, 66], teal: [0.68, 0.12, 210], pink: [0.6, 0.23, 2], blue: [0.55, 0.22, 262], violet: [0.56, 0.24, 305] };
  const BANDS = [[[0, 0], [0.3, 0], [0.31, 0.05], [0.215, 0.095], [0.225, 0.12], [0, 0.12]], [[0.3, 0.5], [0.355, 0.5], [0.4, 0.515], [0.4, 0.56], [0.35, 0.58], [0.3, 0.58]], [[0.15, 0.79], [0.205, 0.79], [0.25, 0.805], [0.25, 0.835], [0.165, 0.855]], [[0.165, 0.855], [0.185, 0.905], [0.155, 0.965], [0.085, 1.02], [0.028, 1.06], [0.05, 1.095], [0, 1.13]]];
  const corner = (r, y, side) => V(Math.sin((side / 6) * Math.PI * 2) * r, y, Math.cos((side / 6) * Math.PI * 2) * r);
  function fanous(S, { at: place, up, turn = 0, glass }) {
    const body = k.group(), axis = V(...up).normalize();
    body.quaternion.setFromUnitVectors(V(0, 1, 0), axis).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ((turn - 30) * Math.PI) / 180)); body.position.copy(place);
    for (const band of BANDS) { const geometry = new THREE.LatheGeometry(band.map(([x, y]) => new THREE.Vector2(x * S, y * S)), 6).toNonIndexed(); geometry.computeVertexNormals(); k.add(new THREE.Mesh(geometry, brass), { parent: body }); }
    k.add(new THREE.Mesh(new THREE.TorusGeometry(0.075 * S, 0.016 * S, 12, 40), brass), { at: [0, 1.2 * S, 0], rot: [0, 30 - turn, 0], parent: body });
    const colours = (side) => { const accent = glass[1 + (side >> 1) % (glass.length - 1)]; return side % 2 ? [glass[0], accent] : [accent, glass[0]]; };
    for (const [r0, y0, r1, y1, lower] of [[0.225, 0.12, 0.355, 0.5, true], [0.35, 0.58, 0.205, 0.79, false]]) for (let side = 0; side < 6; side++) {
      const [a, b, c, d] = [corner(r0, y0, side), corner(r0, y0, side + 1), corner(r1, y1, side + 1), corner(r1, y1, side)].map((p) => p.multiplyScalar(S));
      const low = a.clone().add(b).divideScalar(2), along = b.clone().sub(a).normalize(), rise = c.clone().add(d).divideScalar(2).sub(low), tall = rise.length(), out = V().crossVectors(along, rise.normalize());
      const holder = new THREE.Group(); holder.applyMatrix4(new THREE.Matrix4().makeBasis(along, rise, out).setPosition(low)); body.add(holder);
      const w0 = (r0 * S) / 2, w1 = (r1 * S) / 2, edge = [{ outer: [[-w0, 0], [w0, 0], [w1, tall], [-w1, tall]], holes: [] }], half = (w0 + (w1 - w0) * 0.45) * (lower ? 0.56 : 0.58);
      // A pointed window in the lower panes, a diamond in the upper ones.
      const arch = shape.curve([[half * 0.95, 0.3], [half * 1.12, 0.55], [half * 0.72, 0.76], [0, 0.9]].map(([x, y]) => [x, y * tall]), 10);
      const window = [{ outer: lower ? [[-half * 0.8, tall * 0.13], [half * 0.8, tall * 0.13], ...arch, ...arch.map(([x, y]) => [-x, y]).reverse().slice(1)] : [[0, tall * 0.12], [half * 1.15, tall * 0.5], [0, tall * 0.88], [-half * 1.15, tall * 0.5]], holes: [] }];
      const wide = Math.max(w0, w1), res = 256 / wide, heart = lower ? tall * 0.6 : tall * 0.05;
      const map = k.texture(512, tall * res, (ctx) => {
        ctx.setTransform(res, 0, 0, -res, 256, tall * res);
        for (const [polygons, name] of [[edge, colours(side)[0]], [window, colours(side)[1]]]) {
          const [l, chroma, hue] = COLOURS[name], fill = ctx.createRadialGradient(0, heart, 0, 0, heart, tall * 0.92);
          for (const [stop, value] of name === "amber" ? [[0, [0.965, 0.09, 93]], [0.13, [0.91, 0.145, 84]], [0.42, [0.8, 0.17, 66]], [1, [0.6, 0.17, 46]]] : [[0, [l + 0.2, chroma * 0.6, hue]], [0.3, [l + 0.06, chroma, hue]], [1, [l * 0.66, chroma * 0.95, hue]]]) fill.addColorStop(stop, k.css(value));
          ctx.fillStyle = fill; shape.paint(ctx, polygons); ctx.fill();
        }
      });
      k.slab(edge, { h: 0.012 * S, z: -0.02 * S, bevel: 0, map: new THREE.MeshBasicMaterial({ map }), box: [-wide, 0, wide, tall], parent: holder });
      const lead = 0.008 * S, options = { res: 420 / S, minArea: 0.0004 * S * S };
      k.slab(shape.combine([["add", edge], ["cut", shape.buffer(edge, -3 * lead, options)], ["add", shape.buffer(window, lead, options)], ["cut", shape.buffer(window, -lead, options)]], options), { h: 0.022 * S, z: -0.006 * S, bevel: 0.006 * S, face: brass, parent: holder });
      k.tube([a.toArray(), d.toArray()], 0.013 * S, brass, { parent: body, steps: 4 });
    }
    // Light through the holes of the dome.
    for (let i = 0; i < 12; i++) { const angle = ((i + 0.5) / 12) * Math.PI * 2; k.ball(0.019 * S, k.lamp([0.93, 0.12, 82], 1.15), { at: [Math.sin(angle) * 0.146 * S, 0.93 * S, Math.cos(angle) * 0.146 * S], parent: body }); }
    return { flame: axis.multiplyScalar(0.4 * S).add(place), side: (i) => ({ out: corner(1, 0, i + 0.5).applyQuaternion(body.quaternion), colours: colours(i) }) };
  }
  const great = fanous(4.4, { at: at(over(...home, 0.12)), up: [0.05, 1, 0.12], turn: 14, glass: ["amber", "teal", "pink", "violet"] });
  k.glow(great.flame.clone().add(V(0, 0.2, -1.6)).toArray(), 11, AMBER, 0.5, { sharp: 2.4 });
  k.glow(great.flame.clone().add(V(0, 0, 1.4)).toArray(), 4.4, [0.85, 0.15, 74], 0.13, { sharp: 1.8, front: true });
  const lamp = new THREE.PointLight(k.color(AMBER), 13, 0, 2); lamp.position.copy(great.flame).add(V(0.3, -0.6, 1)); scene.add(lamp);

  // Its light falls through the coloured panes onto the ground.
  const { up, north, east } = spot(...home), reach = 4.6, sheet = new THREE.RingGeometry(0, 1, 96, 24), place = sheet.attributes.position, print = sheet.attributes.uv;
  for (let i = 0; i < place.count; i++) {
    const x = place.getX(i), y = place.getY(i), t = (Math.hypot(x, y) * reach) / R, p = at(up.clone().multiplyScalar(Math.cos(t)).addScaledVector(east.clone().multiplyScalar(x).addScaledVector(north, y).normalize(), Math.sin(t)).multiplyScalar(R * 1.0135));
    print.setXY(i, 0.5 + x / 2, 0.5 + y / 2); place.setXYZ(i, ...p);
  }
  const light = k.texture(1400, 1400, (ctx, w) => {
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, w); ctx.setTransform(w / 2, 0, 0, -w / 2, w / 2, w / 2); ctx.filter = "blur(4px)";
    for (let side = 0; side < 6; side++) {
      const { out, colours } = great.side(side), beam = (half, near, far, name, power) => {
        const fade = ctx.createRadialGradient(0, 0, near, 0, 0, far); [[0, 1], [0.3, 0.52], [0.6, 0.17], [0.85, 0.03], [1, 0]].forEach(([stop, share]) => fade.addColorStop(stop, k.css(k.color(COLOURS[name]).clone().multiplyScalar(power * share))));
        ctx.fillStyle = fade; ctx.beginPath(); ctx.moveTo(near, -near * half); ctx.lineTo(far * 0.8, -far * 0.8 * half); ctx.quadraticCurveTo(far, -far * half * 0.6, far, 0); ctx.quadraticCurveTo(far, far * half * 0.6, far * 0.8, far * 0.8 * half); ctx.lineTo(near, near * half); ctx.fill();
      };
      ctx.save(); ctx.rotate(Math.atan2(out.dot(north), out.dot(east))); beam(0.47, 0.04, 0.98, colours[0], 0.46); beam(0.2, 0.05, 0.98, colours[1], 0.55); ctx.restore();
    }
  });
  scene.add(new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));

  // Lanterns in cities where it is evening already.
  for (const [lon, lat, size, glass] of [[46.7, 24.7, 1.15, ["amber", "violet"]], [51.4, 35.7, 0.95, ["amber", "teal"]], [37.6, 55.7, 0.65, ["amber", "pink"]], [60.6, 56.8, 0.65, ["amber", "violet"]], [90.4, 23.8, 1.1, ["amber", "teal"]], [98, 38, 0.75, ["amber", "pink"]]]) {
    const small = fanous(size, { at: at(over(lon, lat, 0.1)), up: over(lon, lat).normalize().add(V(0, 0.9, 0)).toArray(), turn: random.range(-20, 20), glass });
    k.glow(small.flame.clone().add(V(0, 0, 0.5)).toArray(), size * 2.8, AMBER, 0.55, { sharp: 2.1, front: true });
  }

  view.at = [0, 0, 0]; view.fov = 22;
  look.key.from = [-0.85, 0.62, 0.75]; look.key.power = 0.6; look.key.tint = [0.97, 0.03, 80]; look.sky.power = 0.24; look.sky.tint = [0.9, 0.05, 225]; look.reach = 12; look.vignette = 0.26;
}

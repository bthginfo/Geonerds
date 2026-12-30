/**
 * A brass bowl has just been emptied over the white Earth: the powder flies in an
 * arc and bursts on Algeria, two more countries have their colour already. The
 * powders, the noise and the grains are those of the game.
 */
export default async function cover(k) {
  const { view, look, random, THREE } = k;
  const [{ colourAt, placeOf }, { NOISE, GRAINS }] = await Promise.all(["powders", "glsl"].map((name) => import(new URL(`/src/games/powder-planet/${name}.ts`, location.href).href)));
  const [MAGENTA, , SUN, , TURQUOISE] = Array.from({ length: 7 }, (_, i) => new THREE.Color().setRGB(...colourAt(placeOf(i)), THREE.LinearSRGBColorSpace));
  const vector = (x, y, z) => new THREE.Vector3(x, y, z), glow = (colour, power) => colour.clone().multiplyScalar(power);

  k.add(new THREE.Mesh(new THREE.PlaneGeometry(90, 70), k.paper([0.37, 0.185, 303])), { at: [0, 0, -9], cast: false });

  // ── The Earth: white land in single countries, dust around the places that were hit ──
  const R = 4.9, rotate = [-24, -2, 6], middle = vector(2.5, -1.1, -2.4);
  const towards = (lon, lat) => vector(...k.onGlobe(rotate, 1, lon, lat));
  const HIT = [2, 28], stains = [[...HIT, 0.62, MAGENTA], [45, 24, 0.25, SUN], [23.5, -3, 0.25, TURQUOISE]];
  function dusty(base, share) {
    const material = k.paper(base);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uStain = { value: stains.map(([lon, lat, size]) => new THREE.Vector4(...towards(lon, lat).toArray(), size)) };
      shader.uniforms.uPowder = { value: stains.map(([, , , colour]) => colour) };
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vGround; uniform vec4 uStain[${stains.length}]; uniform vec3 uPowder[${stains.length}];\n${NOISE}\n${GRAINS}`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          vec3 up = normalize(vGround);
          vec4 g = grains(up, 0.0046);
          float lumps = noise(up * 5.0) * 0.5 + noise(up * 13.0) * 0.32 + noise(up * 31.0) * 0.18;
          for (int i = 0; i < ${stains.length}; i++) {
            float away = acos(clamp(dot(up, uStain[i].xyz), -1.0, 1.0)) / uStain[i].w, thick = pow(clamp(1.35 - away - (0.5 - lumps) * 1.1, 0.0, 1.0), 1.4) * ${share.toFixed(2)};
            float least = 0.06 + g.x * 0.62 + g.w * g.w * 0.2, cover = smoothstep(least, least + 0.12, thick);
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, uPowder[i], 0.5 * pow(thick, 0.9)), uPowder[i] * (0.86 + 0.22 * g.z), cover);
            // Powder keeps some strength of its own in the shade, where yellow would turn to olive.
            totalEmissiveRadiance += uPowder[i] * cover * 0.16;
          }`);
    };
    return material;
  }
  const inks = Object.fromEntries(Object.entries({ DZA: MAGENTA, SAU: SUN, COD: TURQUOISE }).map(([code, colour]) => [code, k.paper(colour, { emissive: glow(colour, 0.16) })]));
  const land = dusty([0.985, 0.006, 330], 0.8);
  await k.globe({ r: R, rotate, at: middle.toArray(), whole: false, detail: 50, smooth: 0.03, gap: 0.0028, lift: (code) => (inks[code] ? 0.02 : 0.009), sea: dusty([0.81, 0.09, 302], 0.6), land: (code) => inks[code] ?? land });

  // ── Powder in the air ──
  const clock = { value: 0 }, turn = () => { clock.value = (clock.value + 0.6180339) % 1; };
  /** Lumpy balls that dissolve into grains towards their edge, `thin` ones all over: together they make a soft cloud with real shadows. */
  function cloud(puffs, colour) {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 4), null, puffs.length), matrix = new THREE.Matrix4();
    puffs.forEach(({ at, size }, i) => mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(at)));
    mesh.geometry.setAttribute("aThin", new THREE.InstancedBufferAttribute(new Float32Array(puffs.map(({ thin = 0 }) => thin)), 1));
    const soften = (material) => {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uClock = clock;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\nattribute float aThin; varying float vThin; varying vec3 vAir, vOut, vSee;\n${NOISE}`).replace("#include <begin_vertex>", `#include <begin_vertex>
          vec3 still = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          transformed *= 0.62 + 0.76 * (noise(still * 2.1) * 0.6 + noise(still * 5.3) * 0.4);`).replace("#include <project_vertex>", `#include <project_vertex>
          vAir = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vOut = normalize(mat3(modelMatrix * instanceMatrix) * position);
          vThin = aThin; vSee = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : normalize(cameraPosition - vAir);`);
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vThin; varying vec3 vAir, vOut, vSee; uniform float uClock;\n${NOISE}
          float body(vec3 p) { return noise(p * 2.3) * 0.5 + noise(p * 5.7) * 0.3 + noise(p * 14.0) * 0.2; }`)
          .replace("void main() {", `void main() {
            float lump = body(vAir), facing = max(0.0, dot(normalize(vOut), normalize(vSee))), speck = hash(floor(vAir * 58.0) + 0.5);
            // Mostly grains that stay where they are, and a little that changes with every exposure, so that they have soft edges.
            if (smoothstep(0.08, 0.8, facing * (0.3 + 1.3 * lump)) * (1.0 - vThin) < mix(speck, hash(vec3(gl_FragCoord.xy * 0.713, uClock * 97.0)), 0.4)) discard;`);
        if (material.isMeshLambertMaterial) shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.66 + 0.6 * lump), vec3(1.0, 0.36, 0.64), 0.3 * smoothstep(0.5, 0.85, lump)) * (1.0 + 0.32 * (speck - 0.5));`)
          .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
            vec3 sx = dFdx(vAir), sy = dFdy(vAir), n = normalize((vec4(normal, 0.0) * viewMatrix).xyz), rx = cross(sy, n), ry = cross(n, sx);
            float area = dot(sx, rx);
            n = normalize(abs(area) * n - sign(area) * (dFdx(lump) * rx + dFdy(lump) * ry) * 0.24);
            normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);`);
      };
      return material;
    };
    mesh.material = soften(new THREE.MeshLambertMaterial({ color: colour, emissive: glow(colour, 0.14) }));
    mesh.customDepthMaterial = soften(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    mesh.onBeforeRender = mesh.onBeforeShadow = turn;
    mesh.frustumCulled = false;
    return k.add(mesh);
  }
  /** Crumbs that fly on their own. */
  function crumbs(list, colour) {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: colour, emissive: glow(colour, 0.2) }), list.length), matrix = new THREE.Matrix4(), spin = new THREE.Euler(), wide = vector(0, 0, 0);
    list.forEach(({ at, size }, i) => mesh.setMatrixAt(i, matrix.makeRotationFromEuler(spin.set(random() * 6, random() * 6, 0)).scale(wide.set(size, size * random.range(0.6, 1), size * random.range(0.6, 1))).setPosition(at)));
    mesh.frustumCulled = false;
    return k.add(mesh, { cast: false });
  }
  const within = (radius) => { for (;;) { const p = vector(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)); if (p.length() <= 1) return p.multiplyScalar(radius); } };

  // The bowl hangs in the air at the upper left, its mouth towards the Earth and clear of the button in the corner.
  const mouth = vector(-3.95, 1.95, 1.1), axis = vector(0.82, 0.44, 0.36).normalize();
  const holder = k.group({ at: mouth.toArray() });
  holder.quaternion.setFromUnitVectors(vector(0, 0, 1), axis);
  k.lathe([[0, -1.42], [0.56, -1.4], [0.62, -1.3], [0.98, -1.14], [1.36, -0.78], [1.52, -0.46], [1.58, -0.42], [1.55, -0.36], [1.61, -0.3], [1.58, -0.24], [1.63, 0], [1.78, 0.05], [1.8, 0.12], [1.76, 0.18], [1.6, 0.16], [1.52, -0.3], [1.3, -0.74], [0.94, -1.04], [0, -1.2]], k.shiny([0.84, 0.135, 84], { metal: 0.8, rough: 0.24, reflect: 1.45, side: THREE.DoubleSide }), { parent: holder });

  const out = towards(...HIT), hit = middle.clone().addScaledVector(out, R * 1.01), side = vector(0, 1, 0).cross(out).normalize(), north = out.clone().cross(side);
  const around = (angle, far) => side.clone().multiplyScalar(Math.cos(angle) * far).addScaledVector(north, Math.sin(angle) * far);
  const way = new THREE.CubicBezierCurve3(mouth.clone().addScaledVector(axis, -0.5), mouth.clone().addScaledVector(axis, 2.4), hit.clone().add(vector(-1.5, 2.3, 1.9)), hit.clone().addScaledVector(out, 0.5));
  const puffs = [], loose = [];
  // What is still in the bowl, and the stream out of it: thin in the middle, wide where it arrives.
  const across = vector(0, 1, 0).cross(axis).normalize(), along = axis.clone().cross(across);
  for (let i = 0; i < 150; i++) {
    const angle = random() * 7, far = Math.sqrt(random()) * 1.08;
    puffs.push({ at: mouth.clone().addScaledVector(across, Math.cos(angle) * far).addScaledVector(along, Math.sin(angle) * far).addScaledVector(axis, -0.4 + 0.34 * (1 - far / 1.08) + random.range(-0.08, 0.08)), size: random.range(0.18, 0.31) });
  }
  for (let i = 0; i < 230; i++) {
    const t = (i + random()) / 230, wide = 0.24 + 0.42 * Math.max(0, 1 - t / 0.16) + 0.42 * t * t;
    puffs.push({ at: way.getPoint(t).add(within(wide)), size: (0.14 + 0.3 * random() ** 1.6) * (0.85 + 0.5 * t) });
    if (i % 2 && t > 0.2) puffs.push({ at: way.getPoint(t).add(within(wide * 1.7)), size: random.range(0.2, 0.42), thin: random.range(0.45, 0.85) });
  }
  // The heart of the burst, and plumes thrown out of it on all sides that thin out and fall.
  for (let i = 0; i < 170; i++) { const far = Math.sqrt(random()) * 1.15; puffs.push({ at: hit.clone().add(around(random() * 7, far)).addScaledVector(out, random() * (1.05 - far * 0.5)), size: 0.2 + 0.36 * random() ** 1.5 }); }
  const PLUMES = 15;
  for (let p = 0; p < PLUMES; p++) {
    const angle = ((p + random.range(-0.28, 0.28)) / PLUMES) * Math.PI * 2, reach = random.range(1.25, 2.35), rise = random.range(0.35, 1.05), thick = random.range(0.75, 1.15);
    for (let i = 0; i < 26; i++) {
      const t = (i + random()) / 26, at = hit.clone().add(around(angle, 0.55 + reach * t)).addScaledVector(out, 0.25 + rise * (1.9 * t - 1.5 * t * t) - 0.12 * (0.55 + reach * t) ** 2 * 0.8);
      puffs.push({ at: at.clone().add(within(0.3 * thick * (1 - 0.45 * t))), size: thick * (0.13 + 0.27 * random()) * (1.1 - 0.6 * t), thin: 0.75 * t ** 1.3 });
      puffs.push({ at: at.add(within(0.42)), size: thick * random.range(0.2, 0.4) * (1.1 - 0.4 * t), thin: 0.45 + 0.45 * t });
    }
    for (let i = 0; i < 150; i++) { const t = 0.35 + 0.95 * random() ** 0.8; loose.push({ at: hit.clone().add(around(angle + random.range(-0.16, 0.16), 0.55 + reach * t)).addScaledVector(out, 0.3 + rise * (1.9 * t - 1.3 * t * t) - 0.1 * (0.55 + reach * t) ** 2).add(within(0.22)), size: 0.012 + 0.05 * random() ** 4 }); }
  }
  for (let i = 0; i < 1300; i++) { const t = random.range(0.12, 1); loose.push({ at: way.getPoint(t).add(within(0.5 + 0.75 * Math.sin(Math.PI * t) + 0.5 * t)), size: 0.012 + 0.04 * random() ** 4 }); }
  for (let i = 0; i < 600; i++) loose.push({ at: hit.clone().addScaledVector(out, 0.4).add(within(2.8)), size: 0.012 + 0.04 * random() ** 4 });
  cloud(puffs, MAGENTA);
  crumbs(loose.filter(({ at }) => at.distanceTo(middle) > R * 1.012), MAGENTA);

  look.key.from = [-0.6, 0.78, 1.05]; look.key.soft = 0.12;
  look.sky.power = 0.42; look.sky.tint = [0.95, 0.045, 310];
  look.reach = 10; look.vignette = 0.14;
  view.at = [0, 0, 0];
}

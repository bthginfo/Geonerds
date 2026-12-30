/** The Easter Bunny leads the chicks across the iced planet. Planet and figures are those of the game. */
export default function cover(k) {
  const { THREE } = k;
  k.after = async (ctx, width, height) => {
    const [{ DAWN, Planet }, { Bunny, Crowd, chickGeometry, eggGeometry, HAT, makePaints, nestGeometry, outlineMaterial, Pennant, POLE, shellGeometry, Spots, STICK, stickGeometry }, { buildWorld }, { toVec3 }] = await Promise.all(["planet", "models", "world", "../../components/globe/math"].map((name) => import(new URL(`/src/games/chick-parade/${name}.ts`, location.href).href)));
    const planet = new Planet(buildWorld(await (await fetch("/geo/countries-50m.json")).json())), paints = { ...makePaints(planet.shared), line: outlineMaterial(0.07) }, scene = new THREE.Scene();
    const at = (lat, lng) => new THREE.Vector3(...toVec3(lat, lng));
    // The planet fills the lower part; its middle lies below the picture.
    const R = 0.98 * height, low = 1.32 * height, front = at(2, 14), up = at(92, 14), right = new THREE.Vector3().crossVectors(up, front).normalize();
    const camera = new THREE.PerspectiveCamera(16, width / height, 1, 14), far = height / R / 2 / Math.tan((8 * Math.PI) / 180);
    camera.position.copy(front).multiplyScalar(far); camera.up.copy(up); camera.lookAt(0, 0, 0);
    camera.setViewOffset(width, height, 0, height / 2 - low, width, height);
    camera.updateMatrixWorld();
    planet.shared.uSun.value.copy(front).multiplyScalar(0.62).addScaledVector(up, 0.66).addScaledVector(right, -0.5).normalize();
    planet.shared.uPixel.value = 1.5 / R;
    planet.update(1, 2.2);

    /** Stands something on the ground, upright in the picture and looking `turn` degrees to the right of the viewer. */
    const stand = (lat, lng, size, turn, lift = 0, roll = 0) => {
      const ground = at(lat, lng), above = ground.clone().multiplyScalar(0.5).addScaledVector(up, 0.75).normalize(), side = new THREE.Vector3().crossVectors(above, front).normalize(), face = new THREE.Vector3().crossVectors(side, above);
      const z = face.multiplyScalar(Math.cos((turn * Math.PI) / 180)).addScaledVector(side, Math.sin((turn * Math.PI) / 180)), x = new THREE.Vector3().crossVectors(above, z);
      if (roll) { x.applyAxisAngle(z, roll); above.applyAxisAngle(z, roll); }
      return new THREE.Matrix4().makeBasis(x, above, z).scale(new THREE.Vector3(size, size, size)).setPosition(ground.multiplyScalar(1.012).addScaledVector(above, lift * size));
    };
    const spots = new Spots(planet.shared, 40);
    let shadow = 0;
    const drop = (lat, lng, size, strength = 1) => { const n = at(lat, lng), x = new THREE.Vector3().crossVectors(up, n).normalize(), z = new THREE.Vector3().crossVectors(x, n); spots.set(shadow++, new THREE.Matrix4().makeBasis(x.multiplyScalar(size), n.clone().multiplyScalar(size), z.multiplyScalar(size)).setPosition(n.multiplyScalar(1.017)), false, strength); };

    const bunny = new Bunny(paints);
    for (let i = 0; i < 40; i++) bunny.pose(1 / 60, i / 60, (0.3 + i / 100) % 1, 1, false);
    bunny.pose(1 / 60, 1, 0.2, 1, false);
    bunny.group.matrixAutoUpdate = false;
    bunny.group.matrix.copy(stand(38.5, 41, 0.0605, 30));
    drop(38.5, 41, 0.14);

    const line = [["JPN", "jp", 49, 24, 1000], ["BRA", "br", 53.5, 9, 2212], ["KEN", "ke", 49, -6, 405], ["CAN", "ca", 40, -14, 3330], ["IND", "in", 29, -16, 1717]];
    const chicks = new Crowd(chickGeometry(), paints, line.length), hats = new Crowd(shellGeometry("tip"), paints, line.length, { egg: true }), sticks = new Crowd(stickGeometry(), paints, line.length, { thin: true });
    for (const [i, [, flag, lat, lng, style]] of line.entries()) {
      const size = 0.046, body = stand(lat, lng, size, [40, 34, 24, 12, 4, -4, 2][i], [0.1, 0.9, 0.2, 0.8, 0.1, 0.9, 0.2][i], (i % 2 ? 1 : -1) * 0.07);
      chicks.set(i, body); hats.style(i, style); hats.set(i, body.clone().multiply(HAT)); sticks.set(i, body.clone().multiply(STICK));
      drop(lat, lng, size * 2.1);
      const picture = await k.image(`/flags-true/${flag}.svg`), canvas = document.createElement("canvas"); canvas.width = 360; canvas.height = 240;
      const pen = canvas.getContext("2d"), fit = Math.max(360 / picture.width, 240 / picture.height); pen.drawImage(picture, (360 - picture.width * fit) / 2, (240 - picture.height * fit) / 2, picture.width * fit, picture.height * fit);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
      const pennant = new Pennant(planet.shared, i * 1.9), top = POLE.clone().applyMatrix4(body.clone().multiply(STICK));
      pennant.show(texture); pennant.mesh.visible = true; pennant.mesh.matrixAutoUpdate = false;
      pennant.mesh.matrix.makeBasis(right, up, front).scale(new THREE.Vector3(size, size, size)).setPosition(top.addScaledVector(front, 0.01));
      scene.add(pennant.mesh);
    }
    // Eggs still to be found.
    const eggs = [[26, 17.5, 777, 0.036], [22.5, 45, 3005, 0.036], [17.5, 31, 1499, 0.036]];
    const shells = new Crowd(eggGeometry(), paints, eggs.length, { egg: true }), nests = new Crowd(nestGeometry(), paints, eggs.length, { thin: true });
    eggs.forEach(([lat, lng, style, size], i) => { shells.style(i, style); shells.set(i, stand(lat, lng, size, 0, 0.35, (i % 2 ? 1 : -1) * 0.08)); nests.set(i, stand(lat, lng, size, 0)); drop(lat, lng, size * 2.4); });
    scene.add(planet.group, spots.mesh, bunny.group, ...[chicks, hats, sticks, shells, nests].map((crowd) => crowd.group));

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0); renderer.setSize(width, height, false); renderer.render(scene, camera);

    // Dawn behind the planet.
    ctx.fillStyle = DAWN.top; ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width / 2, low, R * 0.97, width / 2, low, R * 1.62);
    for (const [stop, color] of [[0, DAWN.ground], [0.09, "#ffc49b"], [0.24, DAWN.low], [0.52, DAWN.high], [1, DAWN.top]]) glow.addColorStop(stop, color);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 26; i++) { ctx.globalAlpha = k.random.range(0.25, 0.8); ctx.beginPath(); ctx.arc(k.random.range(0, width), k.random.range(0, height * 0.3), height * k.random.range(0.0012, 0.0032), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    renderer.dispose();
  };
  return "flat";
}

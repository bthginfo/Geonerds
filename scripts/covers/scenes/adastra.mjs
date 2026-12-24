/** The Nile by night, seen from orbit: a stem of light with the delta as its blossom. Every light sits on a real town. */
export default async function cover(k) {
  const { view, look, random, THREE } = k;
  const centre = [30.6, 26.6], R = 34, rotate = [-centre[0], -centre[1], 0];
  k.scene.background = k.color([0.1, 0.035, 265]);
  const ground = k.paper([0.3, 0.05, 262]);
  const globe = await k.globe({ r: R, rotate, sea: k.paper([0.155, 0.05, 262]), land: ground, detail: 50, lift: 0.0009, at: [0, 0, -R] });
  const over = (lon, lat, height = 0.02) => globe.userData.over(lon, lat, height).map((value, axis) => value - (axis === 2 ? R : 0));
  const spots = [];
  const light = (lon, lat, size, power, warm = 0) => spots.push([...over(lon, lat), size, power, warm]);
  const { countries } = await k.json("/src/data/country-cities.json");
  const near = Object.entries(countries).flatMap(([code, cities]) => cities.map((city) => ({ ...city, code }))).filter(({ lo, la }) => Math.hypot((lo - centre[0]) * Math.cos(la / 57.3), la - centre[1]) < 34);
  const gauss = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(random() * 6.283);
  const town = (lon, lat, people) => {
    const spread = 0.012 * people ** 0.19 * 1.35, count = Math.min(420, Math.round((people / 9000) ** 0.72 * 6)) + 5;
    light(lon, lat, 0.1 + people ** 0.3 * 0.0022, 0.5 + Math.min(0.5, people / 8e6), 0.35);
    for (let i = 0; i < count; i++) { const r = Math.abs(gauss()) ** 1.25 * spread, a = random() * 6.283; light(lon + (r * Math.cos(a)) / Math.cos(lat / 57.3), lat + r * Math.sin(a), random.range(0.02, 0.05), random.range(0.5, 1.3), random()); }
  };
  near.forEach(({ lo, la, p }) => town(lo, la, p));
  // Roads: faint beads between neighbouring towns of a country.
  near.forEach((city, i) => near.filter((other, j) => j !== i && other.code === city.code).map((other) => ({ other, d: Math.hypot(other.lo - city.lo, other.la - city.la) })).sort((a, b) => a.d - b.d).slice(0, 2).forEach(({ other, d }) => {
    if (d > 4) return;
    const bend = random.range(-0.16, 0.16);
    for (let t = 0; t < 1; t += 0.05 / d) if (random() < 0.45) light(city.lo + (other.lo - city.lo) * t + gauss() * 0.03 + bend * Math.sin(t * Math.PI) * (city.la - other.la), city.la + (other.la - city.la) * t + gauss() * 0.03 + bend * Math.sin(t * Math.PI) * (other.lo - city.lo), random.range(0.018, 0.036), random.range(0.25, 0.75), random());
  }));
  // Villages along both banks of the Nile from Aswan to Cairo, and all over the delta.
  const nile = (await k.json("/public/geo/waters.json")).find(({ name }) => name === "Nile").geometry, lines = nile.type === "MultiLineString" ? nile.coordinates : [nile.coordinates];
  for (const line of lines) for (const { at: [lon, lat] } of k.shape.walk(line, 0.012)) {
    if (lat < 24 || lat > 30.2) { if (lat > 15 && lat < 24 && random() < 0.05) light(lon + gauss() * 0.05, lat + gauss() * 0.05, 0.025, 0.4, random()); continue; }
    const dense = lat < 25.2 ? 0.5 : lat < 26 ? 0.8 : 1;
    if (random() < dense) light(lon + gauss() * 0.075, lat + gauss() * 0.05, random.range(0.022, 0.06), random.range(0.5, 1.35), random());
    if (random() < 0.03) town(lon + gauss() * 0.05, lat, random.range(30000, 260000));
  }
  const fan = [[31.2, 30.05], [29.95, 31.15], [30.4, 31.42], [31.1, 31.55], [31.85, 31.45], [32.25, 31.2], [32.2, 30.55]];
  for (let i = 0; i < 9000; i++) { const p = [random.range(29.8, 32.4), random.range(30, 31.6)]; if (k.shape.inside(p, fan) && random() < 0.5 + 0.5 * Math.sin(p[0] * 21) * Math.sin(p[1] * 17 + p[0] * 5)) light(...p, random.range(0.02, 0.052), random.range(0.4, 1.3), random()); }
  for (let i = 0; i < 90; i++) { const p = [random.range(29.9, 32.3), random.range(30.1, 31.5)]; if (k.shape.inside(p, fan)) town(...p, random.range(40000, 420000)); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(spots.flatMap(([x, y, z]) => [x, y, z]), 3));
  geometry.setAttribute("spot", new THREE.Float32BufferAttribute(spots.flatMap(([, , , size, power, warm]) => [size, power, warm]), 3));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { scale: { value: 0 }, centre: { value: new THREE.Vector3(0, 0, -R) }, cool: { value: k.color([0.97, 0.05, 95]) }, warm: { value: k.color([0.76, 0.16, 58]) } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: "attribute vec3 spot; uniform float scale; uniform vec3 centre; varying vec2 v; void main() { v = spot.yz; vec4 w = modelMatrix * vec4(position, 1.), p = viewMatrix * w; gl_Position = projectionMatrix * p; gl_PointSize = max(1.5, spot.x * scale * projectionMatrix[1][1] / -p.z); float facing = dot(normalize(w.xyz - centre), normalize(cameraPosition - w.xyz)); v.x *= smoothstep(.0, .3, facing) * mix(1., .4, smoothstep(9., 17., -p.z)); }",
    fragmentShader: "uniform vec3 cool, warm; varying vec2 v; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 1.7); gl_FragColor = vec4(mix(warm, cool, v.y * .8) * v.x * a * .5, 1.); }",
  }));
  points.material.uniforms.scale.value = k.height * 1.6; points.frustumCulled = false;
  k.scene.add(points);
  // A wider bloom over the big cities.
  const bloom = (lon, lat, size, power, sharp) => { if (k.geo.geoDistance([lon, lat], [centre[0], centre[1] - 8]) < 0.42) k.glow(over(lon, lat, 0.05), size, [0.76, 0.15, 58], power * (lat > 33 ? 0.4 : 1), { sharp, front: true }); };
  near.filter(({ p }) => p > 1.2e6).forEach(({ lo, la, p }) => bloom(lo, la, 0.45 + (p / 1e7) * 0.7, 0.09 + Math.min(0.1, p / 8e7)));
  for (let lat = 24.6; lat < 30; lat += 0.25) { const [lon] = lines.flat().filter((p) => Math.abs(p[1] - lat) < 0.15)[0] ?? []; if (lon) bloom(lon, lat, 0.9, 0.05); }
  bloom(31.1, 30.9, 3.2, 0.12, 1.5);
  // Air: a thin blue skin seen edge-on along the horizon.
  const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 128, 96), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tint: { value: k.color([0.72, 0.13, 232]) }, eye: { value: R }, outer: { value: R * 1.035 } },
    vertexShader: "varying vec3 w; varying vec3 c; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; c = (modelMatrix * vec4(0., 0., 0., 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: "varying vec3 w; varying vec3 c; uniform vec3 tint; uniform float eye, outer; void main() { vec3 d = normalize(w - cameraPosition), o = cameraPosition - c; float closest = length(o - d * dot(o, d)); float t = clamp((outer - closest) / (outer - eye), 0., 1.); gl_FragColor = vec4(tint * (pow(t, 2.6) * 1.15 + pow(t, 9.) * 1.6), 1.); }" }));
  air.position.set(0, 0, -R); k.scene.add(air);
  for (let i = 0; i < 260; i++) { const star = new THREE.Vector3(random.range(-60, 60), 90, random.range(-60, 40)); k.glow(star.toArray(), random.range(0.12, 0.42), [0.95, 0.03, 240], random.range(0.25, 0.9)); }
  look.key.from = [-0.5, 0.35, 1]; look.key.power = 0.5; look.key.tint = [0.85, 0.06, 250]; look.sky.power = 0.32; look.reach = 26; look.vignette = 0.25; look.fill = 0.02;
  view.tilt = 50; view.turn = -8; view.fov = 38; view.zoom = 1.85; view.at = [0.4, 0.95, 0];
}

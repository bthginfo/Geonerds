import { blossom, cloud, peaks, snowflake } from "/src/games/journey-home/ornaments.ts";

/** The train home crosses a China of cut paper, on the real trunk line from Ürümqi to Shanghai. Where somebody has got off, a lantern burns. */
export default async function cover(k) {
  const { shape, view, look } = k;
  const GROUND = [0.33, 0.125, 26], LACE = [0.51, 0.19, 29], DEEP = [0.23, 0.085, 25], CREAM = [0.915, 0.06, 82];
  const gold = k.shiny([0.8, 0.14, 82], { metal: 0.7, rough: 0.32 });

  // China as the game shows it: cream paper on a sheet of cinnabar whose edge is lace.
  const earth = await k.world(50, 0.05), land = earth.join(["CHN", "HKG", "MAC"]);
  const map = k.chart(k.geo.geoConicEqualArea().parallels([25, 47]).rotate([-105, 0]).center([0, 36]), { fit: land, box: [15.6, 12.4], at: [0, 0] });
  // Hainan is an island: it keeps its distance, so that the strait can be seen.
  const [main, isle] = shape.largest(map.shape(land), 2), hainan = shape.move(shape.buffer([isle], 0.03, { res: 110, blur: 0.05 }), 0.03, -0.3);
  const outline = [...shape.largest(shape.combine([["add", shape.buffer([main], 0.06, { res: 80, blur: 0.13 })], ["cut", shape.buffer(hainan, 0.2)]], { res: 110 })), ...hainan], [x0, y0, x1, y1] = shape.bounds(outline);
  const box = [x0 - 1, y0 - 1, x1 + 1, y1 + 1], at = (lon, lat) => map.at(lon, lat);
  const LINES = {
    trunk: [[87.6, 43.8], [93.5, 42.6], [98.5, 39.7], [102.6, 37.6], [105.6, 35.4], [109, 34.3], [113.6, 34.5], [117.2, 33.7], [119.4, 32], [121.4, 31.2]],
    north: [[113.6, 34.5], [114.5, 38], [116.4, 39.9], [120, 41], [123.4, 41.8], [125.3, 43.9], [126.6, 45.8]],
    south: [[113.6, 34.5], [114.3, 30.6], [113, 28.2], [113.3, 23.2]],
    west: [[109, 34.3], [104.1, 30.7], [102.7, 25]],
  };
  const line = Object.fromEntries(Object.entries(LINES).map(([name, stops]) => [name, shape.curve(stops.map((stop) => at(...stop)), 24)]));

  k.ground(GROUND, { draw: (ctx) => {
    ctx.strokeStyle = k.css([0.4, 0.14, 27], 0.75); ctx.lineWidth = 0.045; ctx.lineCap = "butt";
    for (let row = 0, y = -8; y < 9; row++, y += 0.42) for (let x = row % 2 ? -12 : -12.84; x < 12; x += 1.68) for (const r of [0.8, 0.54, 0.28]) { ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 0.16, Math.PI * 0.84); ctx.stroke(); }
  } });
  const edge = outline.flatMap(({ outer }) => shape.walk([...outer, outer[0]], 0.56).map(({ at: [x, y], angle }) => { const a = ((angle - 90 * Math.sign(shape.signedArea(outer))) * Math.PI) / 180; return [x + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36]; }));
  const circle = (ctx, [x, y], r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  k.slab(shape.trace(box, (ctx) => {
    shape.paint(ctx, outline); ctx.fill("evenodd"); ctx.lineWidth = 0.7; ctx.stroke();
    for (const spot of edge) circle(ctx, spot, 0.3);
    ctx.globalCompositeOperation = "destination-out";
    for (const spot of edge) circle(ctx, spot, 0.115);
  }, { res: 110, smooth: 1 }), { h: 0.17, bevel: 0.03, face: LACE });
  // Upside down for the ornaments, which are drawn for a screen.
  const cuts = [[blossom, 83, 38.6, 0.95, 0.2], [cloud, 90.2, 36.4, 0.72], [peaks, 88.4, 31.6, 1.02], [peaks, 95.6, 31.8, 0.72], [blossom, 80.6, 33.6, 0.42, 0.5], [cloud, 106.2, 39.6, 0.52], [blossom, 99.6, 28.8, 0.36, 0.1], [snowflake, 121.3, 46.6, 0.62, 0.2], [snowflake, 124.6, 49.8, 0.5, 0.5], [snowflake, 129.6, 47.2, 0.45, 0.1], [blossom, 109, 27.6, 0.5, 0.3], [blossom, 107.4, 31, 0.3, 0.6], [blossom, 108.6, 23.8, 0.3, 0.8]];
  k.slab(shape.trace(box, (ctx) => {
    shape.paint(ctx, outline); ctx.fill("evenodd");
    ctx.globalCompositeOperation = "destination-out"; ctx.scale(1, -1);
    for (const [draw, lon, lat, r, turn] of cuts) { const [x, y] = at(lon, lat); draw(ctx, x, -y, r, turn); }
  }, { res: 130, smooth: 1, tolerance: 0.3 }), { z: 0.2, h: 0.2, bevel: 0.025, face: CREAM });

  // The railway: gold on a dark bed.
  const TOP = 0.4;
  for (const points of Object.values(line)) {
    k.slab(shape.band(points, 0.62), { z: TOP - 0.02, h: 0.06, bevel: 0.015, face: DEEP });
    for (const { at: [x, y], angle } of shape.walk(points, 0.3, 0.1)) k.slab(shape.rounded(0.12, 0.5, 0.02), { z: TOP + 0.03, h: 0.04, bevel: 0.01, face: [0.62, 0.12, 75], at: [x, y, 0], rot: [0, 0, angle] });
    for (const side of [-0.15, 0.15]) k.tube(points.map(([x, y], i) => { const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(bx - ax, by - ay); return [x - ((by - ay) / l) * side, y + ((bx - ax) / l) * side, TOP + 0.09]; }), 0.035, gold, { steps: 260 });
  }

  train(k, line.trunk.map(([x, y]) => [x, y, TOP + 0.12]));

  // Lanterns.
  for (const [lon, lat, size, turn] of [[87.6, 43.8, 0.8, 1], [126.6, 45.8, 0.86, 1], [116.4, 39.9, 0.92, -1], [121.4, 31.2, 0.95, 1], [102.7, 25, 0.9, -1], [113.3, 23.2, 0.86, 1]]) lantern(k, [...at(lon, lat), TOP], size, turn, gold);

  view.tilt = 47; view.turn = -6; view.at = [0.2, -0.42, 0.3]; view.zoom = 0.985; view.fov = 26;
  look.key.soft = 0.08; look.key.power = 0.7; look.sky.power = 0.3;
}

/** A high-speed train of three carriages along a line. The nose points to its end. */
function train(k, points) {
  const { THREE } = k, way = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal"), long = way.getLength();
  const W = 0.98, H = 1.12, CAR = 2.55, NOSE = 1.75, front = long * 0.84;
  const skin = (head) => k.texture(2048, 1024, (ctx, w, h) => {
    const y = (v) => v * h, bar = (from, to, fill) => { for (const [a, b] of [[from, to], [1 - to, 1 - from]]) { ctx.fillStyle = fill; ctx.fillRect(0, y(a), w, y(b - a)); } };
    ctx.fillStyle = "#fbfaf6"; ctx.fillRect(0, 0, w, h);
    bar(0, 0.115, "#4b4a50"); bar(0.185, 0.226, "#c3271b"); bar(0.236, 0.246, "#dcae4a");
    ctx.fillStyle = "#dfe1e4"; ctx.fillRect(0, y(0.43), w, y(0.14));
    const end = head ? 0.5 : 0.95;
    for (let i = 0, n = head ? 4 : 7; i < n; i++) for (const v of [0.272, 1 - 0.272 - 0.085]) { ctx.fillStyle = "#22304a"; ctx.beginPath(); ctx.roundRect(w * (0.05 + ((end - 0.05) * i) / n), y(v), ((end - 0.05) / n) * w * 0.78, y(0.085), 26); ctx.fill(); }
    if (head) {
      ctx.fillStyle = "#1b2740"; ctx.beginPath(); ctx.moveTo(w * 0.68, y(0.41)); ctx.bezierCurveTo(w * 0.76, y(0.36), w * 0.87, y(0.38), w * 0.885, y(0.5)); ctx.bezierCurveTo(w * 0.87, y(0.62), w * 0.76, y(0.64), w * 0.68, y(0.59)); ctx.quadraticCurveTo(w * 0.7, y(0.5), w * 0.68, y(0.41)); ctx.fill();
      for (const v of [0.315, 0.685]) { ctx.fillStyle = "#ffe9a8"; ctx.beginPath(); ctx.ellipse(w * 0.915, y(v), w * 0.022, y(0.026), 0, 0, 7); ctx.fill(); }
    }
  });
  const shapeOf = (ahead) => { const t = Math.max(0, Math.min(1, ahead / NOSE)), round = Math.sqrt(1 - (1 - t) ** 2); return [0.12 + 0.88 * round ** 0.9, 0.2 + 0.8 * round ** 1.35]; };
  function body(from, to, head, material, thin = 1) {
    const rows = head ? 90 : 24, sides = 56, position = [], uv = [], index = [];
    for (let i = 0; i <= rows; i++) {
      const u = i / rows, s = from + (to - from) * u, p = way.getPointAt(s / long), t = way.getTangentAt(s / long), side = new THREE.Vector3(t.y, -t.x, 0).normalize().multiplyScalar(Math.sign(to - from));
      const [wide, high] = head ? shapeOf(Math.abs(to - s)) : [1, 1];
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), n = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** 0.62 * (W / 2) * wide * thin, z = (Math.sign(n) * Math.abs(n) ** (n < 0 ? 0.5 : 0.78) * 0.5 + 0.5) * H * high * thin;
        position.push(p.x + side.x * x, p.y + side.y * x, p.z + 0.05 + z); uv.push(u, 1 - j / sides);
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals();
    material.side = THREE.DoubleSide;
    return k.add(new THREE.Mesh(geometry, material));
  }
  const lacquer = (map) => k.shiny([1, 0, 90], { map, rough: 0.34, coat: 0.6, reflect: 0.75 });
  const cab = lacquer(skin(true)), back = front - CAR * 3.28;
  body(front - CAR * 1.12, front, true, cab);
  body(front - CAR * 2.12, front - CAR * 1.16, false, lacquer(skin(false)));
  body(back + CAR * 1.12, back, true, cab);
  body(back + CAR * 0.8, front - CAR * 0.8, false, k.paper([0.3, 0.01, 260]), 0.86);
}

/** A red lantern on a golden hook, lit from inside. */
function lantern(k, at, size, turn, gold) {
  const { THREE } = k, stand = k.group({ at, size }), hook = 0.66 * turn, RIBS = 14;
  k.slab(k.shape.ellipse(0.34), { h: 0.1, bevel: 0.03, face: gold, parent: stand });
  k.tube([[0, 0, 0.05], [0, 0, 1.4], [0, 0, 2.2], [hook * 0.35, 0, 2.6], [hook * 0.85, 0, 2.58], [hook, 0, 2.3]], 0.045, gold, { parent: stand });
  const body = k.group({ at: [hook, 0, 1.42], parent: stand }), geometry = new THREE.SphereGeometry(1, 112, 40), position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)], fold = 1 - 0.07 * (1 - Math.abs(Math.sin((Math.atan2(z, x) * RIBS) / 2))) ** 3;
    position.setXYZ(i, x * 0.72 * fold, -z * 0.72 * fold, y * 0.6);
  }
  geometry.computeVertexNormals();
  const paper = k.texture(1024, 512, (ctx, w, h) => {
    const light = ctx.createLinearGradient(0, 0, 0, h);
    for (const [stop, value] of [[0, [0.36, 0.145, 27]], [0.2, [0.47, 0.185, 28]], [0.42, [0.63, 0.22, 34]], [0.58, [0.68, 0.205, 42]], [0.8, [0.52, 0.2, 29]], [1, [0.36, 0.145, 27]]]) light.addColorStop(stop, k.css(value));
    ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = k.css([0.33, 0.13, 26], 0.8); ctx.lineWidth = 7;
    for (let i = 0; i <= RIBS; i++) { ctx.beginPath(); ctx.moveTo((i / RIBS) * w, 0); ctx.lineTo((i / RIBS) * w, h); ctx.stroke(); }
  });
  k.add(new THREE.Mesh(geometry, k.paper([1, 0, 90], { map: paper, emissive: new THREE.Color(0.62, 0.62, 0.62), emissiveMap: paper })), { parent: body, receive: false });
  for (const [z, r, h] of [[-0.68, 0.3, 0.15], [0.53, 0.3, 0.15]]) k.rod(r, h, gold, { at: [0, 0, z], parent: body });
  k.rod(0.022, 0.3, gold, { at: [0, 0, 0.64], parent: body });
  k.rod(0.12, 0.5, k.paper([0.8, 0.15, 78]), { at: [0, 0, -1.2], top: 0.06, parent: body });
  const lit = [at[0] + hook * size, at[1], at[2] + 1.42 * size];
  k.glow([lit[0], lit[1] + 0.9, lit[2] - 0.2], 5.2 * size, [0.7, 0.19, 45], 0.5, { sharp: 1.8 });
  k.glow([lit[0], lit[1] - 0.75 * size, lit[2] + 0.1], 1.5 * size, [0.86, 0.15, 75], 0.42, { front: true });
}

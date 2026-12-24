import * as THREE from "three";
import { geoAzimuthalEqualArea, geoAzimuthalEquidistant, geoCentroid, geoCircle, geoConicEqualArea, geoDistance, geoEquirectangular, geoInterpolate, geoMercator, geoOrthographic, geoPath } from "d3-geo";
import { cutOut } from "./board.mjs";
import { ACCENT, color, css } from "./color.mjs";
import { chart, countryList, world } from "./geo.mjs";
import * as shape from "./shape.mjs";
import { createRoom, createStudio } from "./studio.mjs";

const RAD = Math.PI / 180;

/**
 * three's sum over all lamps, but only the key light (the first) leaves a
 * highlight. The sky is another lamp in every exposure and would strew one
 * sparkle each over everything glossy.
 */
const DIRECT = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );", LIGHTS = THREE.ShaderChunk.lights_fragment_begin, SUN = LIGHTS.lastIndexOf(DIRECT, LIGHTS.indexOf("#if ( NUM_RECT_AREA_LIGHTS"));
const CALM_LIGHTS = `${LIGHTS.slice(0, SUN)}{ vec3 gloss = reflectedLight.directSpecular, lacquer = clearcoatSpecularDirect; ${DIRECT} if ( UNROLLED_LOOP_INDEX > 0 ) { reflectedLight.directSpecular = gloss; clearcoatSpecularDirect = lacquer; } }${LIGHTS.slice(SUN + DIRECT.length)}`;
const json = async (url) => (await fetch(url)).json();

/** Repeatable random numbers, so that a rebuild gives the same picture. */
export function dice(seed) {
  let state = 0;
  for (const letter of String(seed)) state = (Math.imul(state ^ letter.codePointAt(0), 2654435761) + 0x9e3779b9) >>> 0;
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.range = (from, to) => from + (to - from) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

export async function createKit({ id, hue, width, height, samples, shadow }) {
  const studio = createStudio({ width, height, samples, shadow });
  const { scene, look, view, renderer } = studio;
  const glyphs = await json("/scripts/covers/glyphs.json");
  const random = dice(id);
  look.backdrop = [0.5, 0.12, hue];
  let room;

  /** A colour in the hue of the game. */
  const tone = (l, c, h = hue) => [l, c, h];

  /** Dull paper. */
  const paper = (value, extra) => new THREE.MeshLambertMaterial({ color: color(value), ...extra });
  /** Lacquer, plastic, metal or glass; reflects the studio. */
  function shiny(value, { rough = 0.28, metal = 0, coat = 0, reflect = 1, ...extra } = {}) {
    room ??= createRoom(renderer, hue, api.room);
    const material = new THREE.MeshPhysicalMaterial({ color: color(value), roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.24, envMap: room, envMapIntensity: reflect, ...extra });
    material.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", CALM_LIGHTS); };
    return material;
  }
  /** Shows its colour no matter how it is lit. Values above 1 glow. */
  const lamp = (value, power = 1, extra) => new THREE.MeshBasicMaterial({ color: color(value).clone().multiplyScalar(power), ...extra });
  const asMaterial = (value) => (value?.isMaterial ? value : paper(value));

  function add(object, { at = [0, 0, 0], rot = [0, 0, 0], size = 1, parent = scene, cast = true, receive = true } = {}) {
    object.position.set(...at);
    object.rotation.set(...rot.map((degrees) => degrees * RAD), "ZYX");
    if (Array.isArray(size)) object.scale.set(...size); else object.scale.setScalar(size);
    object.traverse((part) => { if (part.isMesh) { const glows = part.material?.isMeshBasicMaterial; part.castShadow = cast && !glows; part.receiveShadow = receive; } });
    parent.add(object);
    return object;
  }
  const group = (options) => add(new THREE.Group(), options);

  /**
   * Cuts a shape out of board: `h` is its thickness, `bevel` the chamfer that
   * catches the light, `inset` leaves a gap to the neighbours. `map` prints a
   * texture on the face, stretched over `box` (or over the shape itself).
   */
  function slab(polygons, { z = 0, h = 0.2, bevel = 0.03, round = 1, inset = 0, face, side, map, box, cover, ...place } = {}) {
    if (!polygons.length) return group(place);
    const geometry = cutOut(polygons, { z, h, bevel, round, inset });
    let front = asMaterial(face ?? tone(0.8, 0.1));
    if (map) {
      stretch(geometry, box ?? shape.bounds(polygons), cover);
      front = map.isMaterial ? map : new THREE.MeshLambertMaterial({ map });
    }
    return add(new THREE.Mesh(geometry, [front, side ? asMaterial(side) : map ? paper(ACCENT.paper) : front]), place);
  }

  /** The same board standing upright: y of the shape points up, the face looks at the viewer. `turn` swings it like a door. */
  function stand(polygons, { at, turn: swing = 0, lean = 0, size, parent, ...options } = {}) {
    const holder = group({ at, size, parent });
    holder.rotation.set((90 - lean) * RAD, 0, swing * RAD, "ZYX");
    holder.userData.board = slab(polygons, { ...options, parent: holder });
    return holder;
  }

  /** A thick ribbon through space; `width` is a number or a function of the way along it (0 to 1), `up` the side its face looks to. */
  function ribbon(points, width, thick, material, { up = [0, 0, 1], steps = 120, ...place } = {}) {
    const line = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), false, "centripetal"), wide = typeof width === "function" ? width : () => width;
    const position = [], index = [], above = new THREE.Vector3(...up);
    const stops = Array.from({ length: steps + 1 }, (_, i) => i / steps);
    const rows = stops.map((t) => { const at = line.getPointAt(t), along = line.getTangentAt(t), side = new THREE.Vector3().crossVectors(along, above).normalize(), top = new THREE.Vector3().crossVectors(side, along).normalize(), half = wide(t) / 2; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, h]) => at.clone().addScaledVector(side, s * half).addScaledVector(top, (h * thick) / 2)); });
    const quad = (a, b, c, d) => { const start = position.length / 3; for (const p of [a, b, c, d]) position.push(p.x, p.y, p.z); index.push(start, start + 1, start + 2, start, start + 2, start + 3); };
    for (let i = 0; i < steps; i++) for (let j = 0; j < 4; j++) quad(rows[i][j], rows[i][(j + 1) % 4], rows[i + 1][(j + 1) % 4], rows[i + 1][j]);
    quad(rows[0][3], rows[0][2], rows[0][1], rows[0][0]); quad(...rows[steps]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index); geometry.computeVertexNormals();
    const face = asMaterial(material); face.side = THREE.DoubleSide;
    return add(new THREE.Mesh(geometry, face), place);
  }
  /** Widths for a ribbon that ends in an arrow head. */
  const arrowHead = (width, head = 2.3, length = 0.22) => (t) => (t < 1 - length ? width : width * head * Math.max(0, (1 - t) / length));

  /** Print coordinates from the position on the face; `cover` keeps the picture's proportions and crops. */
  function stretch(geometry, [x0, y0, x1, y1], cover) {
    const position = geometry.attributes.position, uv = new Float32Array(position.count * 2);
    let [w, h] = [x1 - x0, y1 - y0], [ox, oy] = [x0, y0];
    if (cover) { const wide = Math.max(w, h * cover), high = wide / cover; ox -= (wide - w) / 2; oy -= (high - h) / 2; w = wide; h = high; }
    for (let i = 0; i < position.count; i++) { uv[i * 2] = (position.getX(i) - ox) / w; uv[i * 2 + 1] = (position.getY(i) - oy) / h; }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }

  /** The table. `draw` prints on it; its context uses scene units with y up. */
  function ground(value, { z = 0, size = [260, 260], draw, res = 90, area = [22, 15] } = {}) {
    const base = add(new THREE.Mesh(new THREE.PlaneGeometry(...size), asMaterial(value)), { at: [0, 0, z], cast: false });
    if (draw) print(draw, { area, z: z + 0.002, res });
    return base;
  }

  /** A see-through print lying flat on the table. */
  function print(draw, { area = [22, 15], z = 0.01, res = 90, at = [0, 0], glow = 0, ...place } = {}) {
    const map = texture(area[0] * res, area[1] * res, (ctx, w, h) => { ctx.setTransform(res, 0, 0, -res, w / 2 - at[0] * res, h / 2 + at[1] * res); ctx.lineCap = ctx.lineJoin = "round"; draw(ctx); });
    const material = glow ? new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color(glow, glow, glow) }) : new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false });
    return add(new THREE.Mesh(new THREE.PlaneGeometry(...area), material), { ...place, at: [at[0], at[1], z], cast: false });
  }

  function texture(w, h, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w); canvas.height = Math.round(h);
    draw(canvas.getContext("2d"), canvas.width, canvas.height);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter;
    return map;
  }

  const images = new Map();
  const image = (url) => { if (!images.has(url)) images.set(url, (async () => { const picture = new Image(); picture.src = url; await picture.decode(); return picture; })()); return images.get(url); };
  const ratios = await json("/src/data/flag-ratios.json");

  /** A real flag as a print. `ratio` is width by height. */
  async function flag(code, { px = 1200, ratio, wear } = {}) {
    const picture = await image(`/public/flags-true/${code}.svg`), own = ratios[code] ?? picture.naturalWidth / picture.naturalHeight;
    const use = ratio ?? own, map = texture(px, px / use, (ctx, w, h) => {
      const wide = Math.max(w, h * own), high = wide / own;
      ctx.drawImage(picture, (w - wide) / 2, (h - high) / 2, wide, high);
      wear?.(ctx, w, h);
    });
    map.userData = { ratio: use };
    return map;
  }

  /** A flag as a stiff card with rounded corners. */
  async function flagCard(code, { w, height = 1.6, ratio, r = 0.12, h = 0.12, rim, px, wear, ...place } = {}) {
    const map = await flag(code, { ratio, px, wear }), high = w ? w / map.userData.ratio : height, wide = high * map.userData.ratio;
    return slab(shape.rounded(wide, high, r), { h, bevel: 0.025, map, box: [-wide / 2, -high / 2, wide / 2, high / 2], side: rim ?? ACCENT.paper, ...place });
  }

  /** A flag (or any print with a `userData.ratio`) as cloth in the wind; the pole is on the left. `fold` is the depth of the waves. */
  async function flagCloth(code, { height = 3, ratio, fold = 0.28, waves = 1.7, phase = 0, sag = 0.1, slant = 0.5, hang = 0.15, px, shine = 0, ...place } = {}) {
    const map = code.isTexture ? code : await flag(code, { ratio, px }), wide = height * map.userData.ratio;
    const geometry = new THREE.PlaneGeometry(wide, height, 160, 80), position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) / wide + 0.5, v = position.getY(i) / height + 0.5, free = hang + (1 - hang) * Math.min(1, u * 1.8);
      const swing = Math.PI * 2 * (u * waves + (1 - v) * slant * 0.4) + phase;
      position.setZ(i, fold * free * (Math.sin(swing) + 0.28 * Math.sin(swing * 1.9 + 1.1 + v * 2.2)));
      position.setX(i, position.getX(i) - fold * 0.16 * free * Math.cos(swing));
      position.setY(i, position.getY(i) + sag * height * (Math.sin(swing * 0.5 + 0.6) * 0.18 - 0.12) * u + fold * 0.1 * Math.sin(swing));
    }
    geometry.computeVertexNormals();
    return add(new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, ...bright(map, shine) })), place);
  }
  /** Lets a print keep some of its colour in the shade. */
  const bright = (map, share) => (share ? { emissive: new THREE.Color(share, share, share), emissiveMap: map } : {});

  /** Letters as shapes: the capital height is `size`, the text is centred on the origin. */
  function letters(text, { size = 1, gap = 0, align = "centre", lower = false } = {}) {
    const rings = [], factor = size / (lower ? glyphs.xHeight : glyphs.capHeight);
    let x = 0;
    for (const letter of text) {
      const [advance, d] = glyphs.glyphs[letter];
      rings.push(...shape.fromPath(d).map((ring) => ring.map(([px, py]) => [(px + x) * factor, py * factor])));
      x += advance + gap * glyphs.unitsPerEm;
    }
    x -= gap * glyphs.unitsPerEm;
    return shape.move(shape.group(rings), align === "centre" ? (-x * factor) / 2 : align === "right" ? -x * factor : 0, -size / 2);
  }

  /** Writes with the same letters on a canvas whose y points down. */
  function write(ctx, text, x, y, size, align = "centre") {
    const factor = size / glyphs.capHeight, total = [...text].reduce((sum, letter) => sum + glyphs.glyphs[letter][0], 0);
    ctx.save();
    ctx.translate(x - (align === "centre" ? (total * factor) / 2 : align === "right" ? total * factor : 0), y + size / 2);
    ctx.scale(factor, -factor);
    for (const letter of text) { ctx.fill(new Path2D(glyphs.glyphs[letter][1])); ctx.translate(glyphs.glyphs[letter][0], 0); }
    ctx.restore();
  }

  const ball = (radius, material, place = {}) => add(new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 40), asMaterial(material)), place);
  /** A round bar standing on the table (axis along z). */
  const rod = (radius, length, material, { top = radius, sides = 40, ...place } = {}) => { const geometry = new THREE.CylinderGeometry(top, radius, length, sides); geometry.rotateX(Math.PI / 2); geometry.translate(0, 0, length / 2); return add(new THREE.Mesh(geometry, asMaterial(material)), place); };
  const lathe = (profile, material, { sides = 72, ...place } = {}) => { const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides); geometry.rotateX(Math.PI / 2); return add(new THREE.Mesh(geometry, asMaterial(material)), place); };
  const tube = (points, radius, material, { steps = 200, closed = false, ...place } = {}) => add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), closed, "centripetal"), steps, radius, 14, closed), asMaterial(material)), place);

  /** A drop-shaped pin with a round window that faces the viewer; `lean` tips it back so that it is seen well from above. */
  function dropPin({ height: high = 4, r = high * 0.33, h = r * 0.62, window: hole = 0.42, material = ACCENT.coral, bevel = r * 0.13, lean = 0, ...place } = {}) {
    const middle = high - r, angle = Math.asin(r / middle), ring = [];
    const tip = r * 0.07;
    ring.push([-tip * 0.7, tip * 0.5], [0, 0], [tip * 0.7, tip * 0.5]);
    for (let i = 0; i <= 72; i++) { const a = -angle + ((Math.PI + 2 * angle) * i) / 72; ring.push([r * Math.cos(a), middle + r * Math.sin(a)]); }
    const body = [{ outer: ring, holes: hole ? [shape.ellipse(r * hole, r * hole, [0, middle], 64)[0].outer] : [] }];
    const holder = group(place), pin = slab(body, { h, bevel, round: 6, face: asMaterial(material), z: -h / 2, parent: holder });
    pin.rotation.set(Math.PI / 2 - lean * RAD, 0, 0);
    return holder;
  }

  /** A pin with a round head on a needle. The point is at the origin. */
  function needlePin({ height: high = 2, r = 0.32, material = ACCENT.coral, lean = [0, 0], ...place } = {}) {
    const holder = group(place);
    holder.rotation.x += lean[0] * RAD; holder.rotation.y += lean[1] * RAD;
    rod(r * 0.05, high, shiny([0.85, 0.01, 250], { metal: 0.9, rough: 0.25 }), { top: r * 0.11, parent: holder });
    ball(r, asMaterial(material), { at: [0, 0, high], parent: holder });
    return holder;
  }

  /**
   * A globe made of a ball and raised land. `rotate` is the d3 rotation of the
   * side that faces the viewer (+z). `land` returns a colour for a country
   * code, or null to leave it out. With one piece use `whole`.
   */
  async function globe({ r = 3, rotate = [0, 0, 0], sea = tone(0.5, 0.13), land = ACCENT.paper, whole = true, lift = 0.035, detail = 110, smooth: calm = 0, lines, minArea = 0.00002, gap = 0, ...place } = {}) {
    const holder = group(place), earth = await world(detail, calm);
    const projection = geoOrthographic().rotate(rotate).translate([0, 0]).scale(1000).clipAngle(90).precision(0.3);
    const lifted = ([x, y], height) => { const depth = Math.sqrt(Math.max(0, 1 - x * x - y * y)); return [x * height, y * height, depth * height]; };
    if (lines) {
      const print = texture(4096, 2048, (ctx, w, h) => {
        ctx.fillStyle = css(sea); ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = css(lines); ctx.lineWidth = 5;
        for (let lon = 0; lon < 24; lon++) { ctx.beginPath(); ctx.moveTo((lon / 24) * w, h * 0.06); ctx.lineTo((lon / 24) * w, h * 0.94); ctx.stroke(); }
        for (let lat = 1; lat < 12; lat++) { ctx.beginPath(); ctx.moveTo(0, (lat / 12) * h); ctx.lineTo(w, (lat / 12) * h); ctx.stroke(); }
      });
      const ballMesh = ball(r, new THREE.MeshLambertMaterial({ map: print }), { parent: holder });
      ballMesh.quaternion.copy(turned(rotate));
    } else ball(r, sea, { parent: holder });
    const pieces = whole ? [[null, earth.land()]] : [...earth.countries];
    const byColour = new Map();
    for (const [code, object] of pieces) {
      const value = typeof land === "function" ? land(code) : land;
      if (!value) continue;
      const height = typeof lift === "function" ? lift(code) : lift, key = `${value.uuid ?? JSON.stringify(value)}`;
      const bin = byColour.get(key) ?? byColour.set(key, { value, points: [], normals: [] }).get(key);
      const context = { rings: [], beginPath() {}, moveTo(x, y) { this.rings.push([[x / 1000, -y / 1000]]); }, lineTo(x, y) { this.rings[this.rings.length - 1].push([x / 1000, -y / 1000]); }, arc() {}, closePath() {} };
      const parts = object.geometry.type === "MultiPolygon" ? object.geometry.coordinates : [object.geometry.coordinates];
      for (const coordinates of parts) {
        context.rings = [];
        geoPath(projection, context)({ type: "Polygon", coordinates });
        let polygons = shape.group(context.rings, minArea);
        if (gap && polygons.length) polygons = shape.buffer(polygons, -gap, { res: 500, smooth: 0 });
        for (const { outer, holes } of polygons) shell(outer, holes, r, height, lifted, bin);
      }
    }
    for (const { value, points, normals } of byColour.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points), 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(normals), 3));
      add(new THREE.Mesh(geometry, asMaterial(value)), { parent: holder });
    }
    /** Position above a place, in the globe's own space. */
    holder.userData.over = (lon, lat, height = 0) => onGlobe(rotate, r + height, lon, lat);
    return holder;
  }

  function shell(outer, holes, r, height, lifted, bin) {
    const flat = [outer, ...holes], corners = flat.flat(), vectors = (ring) => ring.map(([x, y]) => new THREE.Vector2(x, y));
    const contour = vectors(outer), cuts = holes.map(vectors);
    if (THREE.ShapeUtils.isClockWise(contour)) { outer.reverse(); contour.reverse(); }
    holes.forEach((hole, i) => { if (!THREE.ShapeUtils.isClockWise(cuts[i])) { hole.reverse(); cuts[i].reverse(); } });
    const triangles = THREE.ShapeUtils.triangulateShape(contour, cuts), all = [outer, ...holes].flat(), limit = 0.09;
    const push = (a, b, c) => {
      const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > limit, middle = (p, q) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], n = Math.hypot(...m); return m.map((value) => value / n); };
      const ab = far(a, b), bc = far(b, c), ca = far(c, a);
      if (!ab && !bc && !ca) { for (const p of [a, b, c]) { bin.points.push(...p.map((value) => value * r * (1 + height))); bin.normals.push(...p); } return; }
      const mab = ab && middle(a, b), mbc = bc && middle(b, c), mca = ca && middle(c, a);
      if (ab && bc && ca) { push(a, mab, mca); push(mab, b, mbc); push(mca, mbc, c); push(mab, mbc, mca); }
      else if (ab && bc) { push(a, mab, mbc); push(mab, b, mbc); push(a, mbc, c); }
      else if (bc && ca) { push(b, mbc, mca); push(mbc, c, mca); push(b, mca, a); }
      else if (ca && ab) { push(c, mca, mab); push(mca, a, mab); push(c, mab, b); }
      else if (ab) { push(a, mab, c); push(mab, b, c); }
      else if (bc) { push(b, mbc, a); push(mbc, c, a); }
      else { push(c, mca, b); push(mca, a, b); }
    };
    if (all.length === corners.length) for (const [i, j, k] of triangles) push(lifted(all[i], 1), lifted(all[j], 1), lifted(all[k], 1));
    for (const ring of [outer, ...holes]) for (let i = 0; i < ring.length; i++) {
      const p = lifted(ring[i], 1), q = lifted(ring[(i + 1) % ring.length], 1);
      if (p[2] < 0.02 && q[2] < 0.02) continue;
      const low = r * 0.995, high = r * (1 + height), n = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(new THREE.Vector3(...p)).normalize().toArray();
      for (const [point, reach] of [[p, low], [q, low], [q, high], [p, low], [q, high], [p, high]]) { bin.points.push(...point.map((value) => value * reach)); bin.normals.push(...n); }
    }
  }

  /** The place in space over a longitude and latitude of a globe turned by a d3 rotation. */
  function onGlobe(rotate, radius, lon, lat) {
    const point = new THREE.Vector3(0, 0, 1).applyQuaternion(frameAt(lon, lat)).applyQuaternion(turned(rotate, true));
    return point.multiplyScalar(radius).toArray();
  }
  // Longitude and latitude to a unit vector whose z axis is (0, 0), x east, y north.
  const frameAt = (lon, lat) => { const p = new THREE.Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)); return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p); };
  /** d3 rotation [lambda, phi, gamma] as a turn of the ball; `plain` skips the offset of three's own sphere print. */
  function turned([lambda = 0, phi = 0, gamma = 0], plain = false) {
    const y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lambda * RAD);
    const x = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -phi * RAD);
    const z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), gamma * RAD);
    const all = z.multiply(x).multiply(y);
    return plain ? all : all.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2));
  }

  /** Turns an object so that its z axis points away from the middle of a globe. */
  function upright(object, normal, spin = 0) {
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...normal).normalize());
    if (spin) object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin * RAD));
    return object;
  }

  /** A soft spot of light that adds to what is behind it; `front` keeps solid things from cutting it off. */
  let halo;
  function glow(at, size, value, power = 1, { parent = scene, sharp = 2.2, front = false } = {}) {
    halo ??= new Map();
    if (!halo.has(sharp)) halo.set(sharp, texture(256, 256, (ctx) => { const data = ctx.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const d = Math.hypot((i % 256) - 127.5, Math.floor(i / 256) - 127.5) / 127.5, v = 255 * Math.max(0, 1 - d) ** sharp; data.data.set([v, v, v, 255], i * 4); } ctx.putImageData(data, 0, 0); }));
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo.get(sharp), color: color(value).clone().multiplyScalar(power), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: !front }));
    sprite.position.set(...at); sprite.scale.set(...(Array.isArray(size) ? size : [size, size]), 1);
    parent.add(sprite);
    return sprite;
  }

  /** Light painted on an upright sheet of air, at depth `y`; its context uses scene units with y up. */
  function beams(draw, { y = 3, area = [24, 16], at = [0, 0], res = 60, power = 1, blur = 0 } = {}) {
    const map = texture(area[0] * res, area[1] * res, (ctx, w, h) => { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h); if (blur) ctx.filter = `blur(${blur * res}px)`; ctx.setTransform(res, 0, 0, -res, w / 2 - at[0] * res, h / 2 + at[1] * res); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = ctx.lineJoin = "round"; draw(ctx); });
    const mesh = add(new THREE.Mesh(new THREE.PlaneGeometry(...area), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(power, power, power) })), { at: [at[0], y, at[1]], rot: [90, 0, 0], cast: false, receive: false });
    return mesh;
  }

  const api = {
    THREE, id, hue, width, height, scene, look, view, studio, renderer, random, dice, shape, accent: ACCENT, room: {},
    tone, color, css, paper, shiny, lamp, add, group, slab, stand, ribbon, arrowHead, ground, print, texture, image, flag, flagCard, flagCloth, letters, write,
    ball, rod, lathe, tube, dropPin, needlePin, globe, onGlobe, turned, upright, glow, beams,
    world, chart, countryList, json, geoCentroid,
    geo: { geoAzimuthalEqualArea, geoAzimuthalEquidistant, geoCircle, geoConicEqualArea, geoDistance, geoEquirectangular, geoInterpolate, geoMercator, geoOrthographic, geoPath },
    /** Drawn over the finished exposure, in picture pixels. */
    after: null,
  };
  return api;
}

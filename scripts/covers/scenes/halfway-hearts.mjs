import { CITIES } from "/src/games/halfway-hearts/cities.ts";
import { heartGeometry } from "/src/games/halfway-hearts/folded-heart.ts";
import { birdGeometry, ELBOW } from "/src/games/halfway-hearts/paper-bird.ts";

/** Berlin and Los Angeles meet exactly halfway, in the Canadian Arctic: there a folded heart stands, and two paper birds have just arrived. */
export default async function cover(k) {
  const { THREE, view, look, shape, random } = k;
  const V = (...p) => new THREE.Vector3(...p), RAD = Math.PI / 180;
  const ROSE = [0.77, 0.095, 6], LACE = [0.4, 0.125, 357], HEART = [0.47, 0.2, 8];
  const left = CITIES["los-angeles"], right = CITIES.berlin, [lng, lat] = k.geo.geoInterpolate([left.lng, left.lat], [right.lng, right.lat])(0.5), home = { lng, lat };

  // The globe is turned so that the heart stands near its top and both ways are equally long to the left and to the right.
  const R = 7.7, middle = V(0, -7.55, 0), LEAN = 28 * RAD;
  const unit = ({ lat, lng }) => V(Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lng * RAD));
  const up = unit(home), east = unit(right).addScaledVector(up, -up.dot(unit(right))).normalize(), front = up.clone().multiplyScalar(Math.sin(LEAN)).addScaledVector(V().crossVectors(east, up), Math.cos(LEAN));
  const centre = [-Math.atan2(front.x, front.z) / RAD, -Math.asin(front.y) / RAD], [x, y] = k.onGlobe([...centre, 0], 1, home.lng, home.lat);
  const rotate = [1, -1].map((sign) => [...centre, (sign * Math.atan2(x, y)) / RAD]).sort((a, b) => Math.abs(k.onGlobe(a, 1, home.lng, home.lat)[0]) - Math.abs(k.onGlobe(b, 1, home.lng, home.lat)[0]))[0];
  const over = (lng, lat, height = 0) => V(...k.onGlobe(rotate, R + height, lng, lat)).add(middle);

  // A dark card with pin-pricks, a little lighter behind the heart.
  k.ground([0.24, 0.095, 356], { z: -4.5, area: [30, 20], res: 70, draw: (ctx) => {
    const light = ctx.createRadialGradient(0, 1.6, 0, 0, 1.6, 10.5);
    for (const [stop, value] of [[0, [0.44, 0.15, 358]], [0.45, [0.31, 0.12, 357]], [1, [0.18, 0.07, 355]]]) light.addColorStop(stop, k.css(value));
    ctx.fillStyle = light; ctx.fillRect(-15, -10, 30, 20);
    for (let i = 0; i < 70; i++) { ctx.fillStyle = k.css([0.93, 0.05, 20], random.range(0.35, 0.9)); ctx.beginPath(); ctx.arc(random.range(-10, 10), random.range(-1, 7), random.range(0.02, 0.05), 0, 7); ctx.fill(); }
  } });

  // The sheet of lace behind the globe, with hearts punched into its scallops.
  const COUNT = 34, step = (Math.PI * 2) / COUNT, rim = R * 1.2, bump = rim * step * 0.6;
  const spots = Array.from({ length: COUNT }, (_, i) => (i + 0.5) * step), onRim = (angle, r) => [Math.sin(angle) * r, Math.cos(angle) * r];
  const heartPath = (ctx, r) => { ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(-r * 1.5, r * 0.15, -r * 0.95, r * 1.15, 0, r * 0.45); ctx.bezierCurveTo(r * 0.95, r * 1.15, r * 1.5, r * 0.15, 0, -r); ctx.fill(); };
  const lace = shape.trace([-R * 1.5, 0, R * 1.5, R * 1.5], (ctx) => {
    ctx.beginPath(); ctx.arc(0, 0, rim, 0, 7); ctx.fill();
    for (const angle of spots) { ctx.beginPath(); ctx.arc(...onRim(angle, rim), bump, 0, 7); ctx.fill(); }
    ctx.globalCompositeOperation = "destination-out";
    for (const angle of spots) {
      ctx.save(); ctx.translate(...onRim(angle, rim * 1.012)); ctx.rotate(-angle); heartPath(ctx, bump * 0.44); ctx.restore();
      ctx.beginPath(); ctx.arc(...onRim(angle + step / 2, rim * 0.965), 0.12, 0, 7); ctx.fill();
      ctx.save(); ctx.rotate(-angle); ctx.beginPath(); ctx.roundRect(-0.42, rim * 0.905, 0.84, 0.2, 0.1); ctx.fill(); ctx.restore();
    }
  }, { res: 70, smooth: 1 });
  k.slab(lace, { z: -2.2, h: 0.14, bevel: 0.03, face: LACE, at: [middle.x, middle.y, 0] });

  // The paper Earth: cream gores, and the land glued on in rose.
  const gores = k.texture(4096, 2048, (ctx, w, h) => {
    for (let i = 0; i < 24; i++) {
      const fold = ctx.createLinearGradient((i / 24) * w, 0, ((i + 1) / 24) * w, 0);
      for (const [stop, light] of [[0, 0.905], [0.05, 0.95], [0.9, 0.95], [1, 0.925]]) fold.addColorStop(stop, k.css([light, 0.032, 68]));
      ctx.fillStyle = fold; ctx.fillRect((i / 24) * w, 0, w / 24 + 1, h);
    }
  });
  const globe = await k.globe({ r: R, rotate, at: middle.toArray(), detail: 50, smooth: 0.05, lift: 0.011, sea: new THREE.MeshLambertMaterial({ map: gores }), land: ROSE });
  globe.children[0].quaternion.copy(k.turned(rotate));

  // The heart: glossy card with a fold, glued on a white one.
  const S = 4.15, foot = over(home.lng, home.lat, 0.14), heart = k.group({ at: [foot.x, foot.y, foot.z + 0.3], rot: [0, -4, 0], size: S });
  const card = (grow, back, material) => { material.side = THREE.DoubleSide; k.add(new THREE.Mesh(heartGeometry(grow, back), material), { parent: heart }); };
  card(1.12, 0.1, k.paper([0.965, 0.014, 50]));
  card(1, 0, k.shiny(HEART, { rough: 0.26, coat: 0.8, reflect: 0.3 }));

  // Both ribbons lie on the shortest way from the cities to the heart.
  for (const [city, colour] of [[left, [0.6, 0.215, 4]], [right, [0.44, 0.165, 350]]]) {
    const way = k.geo.geoInterpolate([city.lng, city.lat], [home.lng, home.lat]), points = Array.from({ length: 25 }, (_, i) => over(...way(i / 24), 0.17));
    k.ribbon(points.map((p) => p.toArray()), 0.44, 0.05, colour, { up: points[12].clone().sub(middle).normalize().toArray(), steps: 200 });
    k.upright(k.slab(shape.annulus(0.5, 0.2), { h: 0.08, bevel: 0.025, face: [0.985, 0.006, 60], at: over(city.lng, city.lat, 0.16).toArray() }), over(city.lng, city.lat).sub(middle).toArray());
  }

  // The two birds. Their wings are longer than in the game, where they have to stay small.
  const bird = (at, forward, size, flap, colour) => {
    const geometry = birdGeometry(), p = geometry.attributes.position, wing = geometry.attributes.aWing;
    for (let i = 0; i < p.count; i++) {
      const reach = Math.abs(wing.getX(i)) * 1.25, side = Math.sign(wing.getX(i)), inner = Math.min(reach, ELBOW * 1.25), outer = reach - inner, bend = flap * 0.7;
      p.setX(i, p.getX(i) - outer * 0.42);
      p.setY(i, p.getY(i) + Math.sin(flap) * inner + Math.sin(bend) * outer);
      p.setZ(i, p.getZ(i) + side * (Math.cos(flap) * inner + Math.cos(bend) * outer));
    }
    geometry.computeVertexNormals();
    const f = V(...forward).normalize(), side = V().crossVectors(f, V(0, 1, 0.05)).normalize(), top = V().crossVectors(side, f);
    k.add(new THREE.Mesh(geometry, k.paper(colour, { flatShading: true, side: THREE.DoubleSide })), { at, size, receive: false }).quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, top, side));
  };
  bird([-4.2, 0.72, 3.6], [1, 0.2, 0.6], 2.8, 1.2, [0.95, 0.025, 30]);
  bird([4.2, 0.72, 3.6], [-1, 0.2, 0.6], 2.8, 1.2, [0.85, 0.085, 358]);

  view.fov = 24; view.at = [0, 0, 0];
  look.key.from = [-0.7, 0.74, 1]; look.key.power = 0.76; look.key.soft = 0.085; look.sky.power = 0.3; look.sky.tint = [0.95, 0.03, 10]; look.reach = 12; look.vignette = 0.2;
}

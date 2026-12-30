import * as THREE from "three";
import type { GlobeSceneHandle } from "@/components/globe/globe-host";
import { angleBetween, clamp, cross, damp, dot, normalize, raySphere, rotateAround, toLatLng, toVec3, type Vec3 } from "@/components/globe/math";
import { Stage } from "@/components/globe/stage";
import { createSeededRandom } from "@/lib/random";
import { Bits, BOAT, Bunny, carrotGeometry, chickGeometry, Crowd, eggGeometry, figure, FoxModel, HAT, LANDMARKS, makePaints, moaiGeometry, nestGeometry, Pennant, PLANTS, POLE, shellGeometry, Spots, STICK, stickGeometry, type Plant } from "./models";
import { dawnSky, groundAt, LIFT, Planet } from "./planet";
import { eastOf, northOf, SPEED, stepsApart, wayTo, type Input, type ParadeSim, type SimEvent } from "./sim";
import { buildWorld, cellAt, EASTER, EASTER_ISLAND, isLand, ownerAt, scaleAt, type World } from "./world";

const DEG = Math.PI / 180;
const FOV = 38;
/** The camera stands south of the bunny and looks down at this angle from the vertical. */
const TILT = 37 * DEG;
/** Figures lean back a little, so that the camera sees faces instead of heads. */
const LEAN = 0.36;
const INTRO_SECONDS = 3;
const BUNNY = 1.5, CHICK = 1.2, EGG = 1.25;
const GOLD = 4096;
const CONFETTI = ["#ff5d8f", "#ffd23f", "#2fb9d6", "#7b3ff2", "#7bd36a", "#ffffff"];

let cached: Promise<World> | null = null;
/** The planet is built once per visit. */
export function loadWorld(): Promise<World> {
  cached ??= fetch("/geo/countries-50m.json").then((response) => { if (!response.ok) throw new Error(`Map ${response.status}`); return response.json(); }).then((map) => buildWorld(map));
  cached.catch(() => { cached = null; });
  return cached;
}

/** Things React does not redraw every frame. */
export interface ParadeHud {
  /** Bar with the time left; scaled from 0 to 1. */
  time: HTMLElement | null;
  /** The crack in the egg; its line grows as the time runs out. */
  crack: SVGPathElement | null;
  /** Sits at the edge of the picture and points to a fox out of sight. */
  fox: HTMLElement | null;
  /** Bunny and, if the way is shown, the egg on the little map; left and top in percent. */
  here: HTMLElement | null;
  there: HTMLElement | null;
}
interface Options {
  container: HTMLElement;
  /** Makes the run once the planet is there. */
  start: (world: World) => ParadeSim;
  hud: ParadeHud;
  reducedMotion: boolean;
  /** Path of a flag picture. */
  flag: (code: string) => string;
  name: (code: string) => string;
  onEvent: (event: SimEvent) => void;
  /** The bunny crossed a border; null at sea. */
  onPlace: (code: string | null) => void;
  /** The camera has arrived and the clock starts. */
  onGo: () => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

/** The little map shows this part of the world. */
export const MAP_TOP = 80, MAP_BOTTOM = -58;

/** Places of mountains, so that ranges stand where they belong. */
const PEAKS: [number, number, number?][] = [[46.9, 10.6, 0.9], [45.2, 6.9, 0.9], [42.6, 0.8, 0.8], [47.4, 25, 0.8], [61.6, 8.8], [67.2, 17], [58.5, 59.2], [64.2, 60], [43.1, 43.6, 0.9], [28.9, 83.6], [31.2, 78.6], [35.6, 76.6, 0.9], [42.2, 79], [49.6, 88], [36.2, 86], [33, 92], [31.9, -5.6], [10.4, 38.6], [-29.2, 28.4, 0.8], [40.2, -106.4], [46, -113.6], [52.4, -118], [59, -127], [63.2, -150.6], [24.6, -105.2], [5.2, -75.6], [-1.6, -78.4, 0.8], [-9.7, -76.4], [-15.2, -71], [-21.4, -67.6], [-27.6, -68.4], [-32.9, -69.8], [-41.6, -71.2], [-49, -72.4], [-43.7, 170.6], [-5.2, 141.6], [56, 160], [65, 128], [32.6, 49.8], [35.6, 70.2, 0.8], [-36.4, 148.2], [61.6, 140.6], [19.4, 101.8, 0.7]];
const DRY: [number, number, number, number][] = [[15.5, 31.5, -16, 35], [13, 32, 35, 59], [37, 46, 55, 66], [37, 45.5, 88, 109], [-31, -18.5, 118, 143], [-28, -18, 12.5, 24], [-27, -17, -71.5, -67], [28, 38, -118, -103], [24, 30, 60, 73], [28, 36, 53, 62]];

export class ParadeScene implements GlobeSceneHandle {
  readonly ready: Promise<void>;
  /** Written by the controls. */
  readonly input: Input = { way: null, goal: null };
  paused = false;
  /** Mouse held down: the bunny runs towards this point of the window. */
  pointer: { x: number; y: number } | null = null;
  /** Replaces the player, for tests. */
  autopilot: ((sim: ParadeSim) => Input) | null = null;
  private readonly stage: Stage;
  private run: Run | null = null;
  private disposed = false;
  /** Covered pixels at the top and bottom: what is wanted, and what the picture has reached. */
  private wanted = { top: 56, bottom: 0 };
  private inset = { top: 56, bottom: 0 };

  constructor(private readonly options: Options) {
    this.stage = new Stage({ container: options.container, fov: FOV, near: 0.02, far: 12, onFrame: this.frame, onContextLost: options.onContextLost, onContextRestored: options.onContextRestored });
    this.stage.scene.add(dawnSky());
    this.ready = loadWorld().then((world) => {
      if (this.disposed) return;
      this.run = new Run(this.stage, world, options.start(world), options, this);
      this.stage.start();
    });
  }
  get sim() { return this.run?.sim ?? null; }
  /** Pixels covered by panels. The picture glides into the free space. */
  setInsets(top: number, bottom: number) { this.wanted = { top, bottom }; if (this.options.reducedMotion) this.inset = this.wanted; }
  /** Place on the ground under a point of the screen. Snaps to an egg close by. */
  pick(clientX: number, clientY: number): Vec3 | null {
    const { run } = this;
    if (!run) return null;
    const { origin, direction } = this.stage.ray(clientX, clientY), hit = raySphere(origin, direction, 1 + LIFT * 0.6 * run.scale);
    if (!hit) return null;
    const place = normalize(hit), egg = run.sim.eggs.find((e) => !e.open && stepsApart(place, e.at) < 3.6);
    return egg ? egg.at : place;
  }
  /** Direction from the bunny to the pointer as east and north. The view is squeezed from top to bottom. */
  private towardPointer(): [number, number] | null {
    const rect = this.options.container.getBoundingClientRect(), p = this.stage.project(this.run!.sim.position), x = this.pointer!.x - rect.left - p.x, y = (rect.top + p.y - this.pointer!.y) / Math.cos(TILT);
    return Math.hypot(x, y) < 16 ? null : [x, y];
  }
  private frame = (dt: number, time: number) => {
    if (this.pointer && this.run) this.input.way = this.towardPointer();
    const { inset, wanted } = this;
    this.inset = { top: damp(inset.top, wanted.top, 4, dt), bottom: damp(inset.bottom, wanted.bottom, 4, dt) };
    this.stage.setInsets(Math.round(this.inset.top), Math.round(this.inset.bottom));
    this.run?.frame(dt, time);
  };
  dispose() {
    this.disposed = true;
    this.run?.dispose();
    this.stage.dispose();
  }
}

/** One run on one planet. */
class Run {
  /** Size of things around the bunny, smoothed for the camera. */
  scale: number;
  private readonly planet: Planet;
  private readonly bunny: Bunny;
  private readonly fox: FoxModel;
  private readonly eggs: Crowd;
  private readonly nests: Crowd;
  private readonly chicks: Crowd;
  private readonly hats: Crowd;
  private readonly boats: Crowd;
  private readonly sticks: Crowd;
  private readonly carrots: Crowd;
  private readonly moai: Crowd;
  private readonly pennants: Pennant[] = [];
  private readonly spots: Spots;
  private readonly bits: Bits;
  private readonly arrow = new THREE.Group();
  private readonly goal: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly labels = new Map<string, { element: HTMLElement; at: Vec3 }>();
  private readonly born = new Map<number, number>();
  private readonly textures: THREE.Texture[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly tall = new THREE.Matrix4();
  private intro: number;
  private gone = false;
  private look: Vec3 = [0, 0, 0];
  private place: string | null | undefined = undefined;
  private shake = 0;
  private hop = 0;
  private golden = 0;
  private party = 0;
  private stopped = false;
  private rain = 0.4;
  private readonly spun = new Map<string, number>();

  constructor(private readonly stage: Stage, private readonly world: World, readonly sim: ParadeSim, private readonly options: Options, private readonly host: ParadeScene) {
    const { scene } = stage, planet = this.planet = new Planet(world), paints = makePaints(planet.shared);
    this.scale = this.scaleOf(sim.position);
    this.intro = options.reducedMotion ? 0 : INTRO_SECONDS;
    this.bunny = new Bunny(paints);
    this.fox = new FoxModel(paints);
    this.fox.group.visible = false;
    this.bunny.group.matrixAutoUpdate = this.fox.group.matrixAutoUpdate = false;
    this.eggs = new Crowd(eggGeometry(), paints, sim.eggs.length, { egg: true });
    this.nests = new Crowd(nestGeometry(), paints, sim.eggs.length, { thin: true });
    this.chicks = new Crowd(chickGeometry(), paints, 14);
    this.hats = new Crowd(shellGeometry("tip"), paints, 14, { egg: true });
    this.boats = new Crowd(shellGeometry("bottom"), paints, 14, { egg: true });
    this.sticks = new Crowd(stickGeometry(), paints, 14, { thin: true });
    this.carrots = new Crowd(carrotGeometry(), paints, sim.carrots.length);
    this.moai = new Crowd(moaiGeometry(), paints, 6);
    this.spots = new Spots(planet.shared, 14 + 2 + sim.eggs.length + sim.carrots.length);
    this.bits = new Bits(planet.shared);
    for (let i = 0; i < 14; i++) { const p = new Pennant(planet.shared, i * 1.7); p.mesh.matrixAutoUpdate = false; this.pennants.push(p); }
    this.goal = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, uniforms: { uTime: planet.shared.uTime },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uTime; varying vec2 vUv; void main() { float d = length(vUv), t = fract(uTime * 1.2); float ring = smoothstep(0.09, 0.03, abs(d - 0.5)) + smoothstep(0.12, 0.0, abs(d - t)) * (1.0 - t); gl_FragColor = vec4(1.0, 1.0, 1.0, clamp(ring, 0.0, 1.0) * 0.9); }",
    }));
    this.goal.matrixAutoUpdate = false;
    this.goal.visible = false;
    this.goal.renderOrder = 5;
    const chevron = (grow: number, color: string, order: number) => {
      const shape = new THREE.Shape([[0, 1.5], [1.35, -0.6], [0.62, -0.6], [0, 0.42], [-0.62, -0.6], [-1.35, -0.6]].map(([x, y]) => new THREE.Vector2(x * grow, y * grow + (grow - 1) * -0.25)));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, side: THREE.DoubleSide }));
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      return mesh;
    };
    this.arrow.add(chevron(1.32, "#5b2350", 6), chevron(1, "#ffc21a", 7));
    this.arrow.matrixAutoUpdate = false;
    this.arrow.visible = false;
    for (const crowd of [this.eggs, this.nests, this.chicks, this.hats, this.boats, this.sticks, this.carrots, this.moai]) scene.add(crowd.group);
    scene.add(planet.group, this.bunny.group, this.fox.group, this.spots.mesh, this.bits.mesh, this.goal, this.arrow, ...this.pennants.map((p) => p.mesh));
    this.grow(paints);
    sim.eggs.forEach((egg, i) => { this.eggs.style(i, egg.golden ? GOLD : egg.style); });
    this.setEggs(options.reducedMotion ? 1 : 0, 0);
    this.look = sim.position;
    if (!this.intro) { this.gone = true; queueMicrotask(options.onGo); }
  }

  private scaleOf(p: Vec3) { const { lat, lng } = toLatLng(p); return scaleAt(lat, lng); }

  /** Stands something on the ground. `toward` is where it looks; `size` in steps. */
  private stand(p: Vec3, toward: Vec3 | null, size: number, options: { up?: number; lean?: number; squash?: number; roll?: number } = {}, out = this.matrix): THREE.Matrix4 {
    const { lat, lng } = toLatLng(p), s = scaleAt(lat, lng), step = s * DEG, e = eastOf(p), n = northOf(p), lean = options.lean ?? LEAN, c = Math.cos(lean), k = Math.sin(lean);
    const up: Vec3 = [p[0] * c + n[0] * k, p[1] * c + n[1] * k, p[2] * c + n[2] * k], back: Vec3 = [n[0] * c - p[0] * k, n[1] * c - p[1] * k, n[2] * c - p[2] * k];
    let a = 0, b = -1;
    if (toward) { a = dot(toward, e); b = dot(toward, n); const l = Math.hypot(a, b) || 1; a /= l; b /= l; }
    const z: Vec3 = [e[0] * a + back[0] * b, e[1] * a + back[1] * b, e[2] * a + back[2] * b], x = cross(up, z), r = groundAt(this.world, lat, lng) + (options.up ?? 0) * step, h = size * step, q = options.squash ?? 1, w = h / Math.sqrt(q);
    if (options.roll) { const cr = Math.cos(options.roll), sr = Math.sin(options.roll), x0 = [...x] as Vec3, u0 = [...up] as Vec3; for (let i = 0; i < 3; i++) { x[i] = x0[i] * cr + u0[i] * sr; up[i] = u0[i] * cr - x0[i] * sr; } }
    return out.set(x[0] * w, up[0] * h * q, z[0] * w, p[0] * r, x[1] * w, up[1] * h * q, z[1] * w, p[1] * r, x[2] * w, up[2] * h * q, z[2] * w, p[2] * r, 0, 0, 0, 1);
  }
  /** Flat on the ground, one unit is one step. */
  private flat(p: Vec3, size: number, toward?: Vec3, lift = 0.08) { return this.stand(p, toward ?? null, size, { lean: 0, up: lift }); }

  // ── Everything that stands still ──

  private grow(paints: ReturnType<typeof makePaints>) {
    const { sim, world } = this, random = createSeededRandom("chick-parade-plants"), taken: { at: Vec3; far: number }[] = [...sim.eggs.map((e) => ({ at: e.at, far: 5 })), { at: sim.position, far: 3 }];
    const free = (p: Vec3, far: number) => taken.every((t) => Math.abs(t.at[0] - p[0]) > 0.3 || stepsApart(p, t.at) > Math.max(far, t.far));
    const still = (object: THREE.Object3D, p: Vec3, size: number, turn = 0) => { object.matrixAutoUpdate = false; object.matrix.copy(this.stand(p, rotateAround([-northOf(p)[0], -northOf(p)[1], -northOf(p)[2]], p, turn), size)); object.traverse((o) => { o.frustumCulled = true; }); this.stage.scene.add(object); };
    for (const mark of LANDMARKS) {
      const p = toVec3(mark.lat, mark.lng);
      if (!free(p, 3.4)) continue;
      taken.push({ at: p, far: 4.5 });
      still(figure(mark.build(), paints, { thin: true }), p, mark.size * 1.25, 0.35);
    }
    const lists = new Map<Plant, { at: Vec3; size: number; turn: number }[]>();
    const add = (kind: Plant, p: Vec3, size: number) => { (lists.get(kind) ?? lists.set(kind, []).get(kind)!).push({ at: p, size, turn: random() * 6.28 }); taken.push({ at: p, far: 5.5 }); };
    for (const [lat, lng, size = 1] of PEAKS) { const p = toVec3(lat, lng); if (isLand(world, lat, lng) && free(p, 4)) add("peak", p, size * 1.25); }
    const byTheSea = (lat: number, lng: number) => [0, 45, 90, 135, 180, 225, 270, 315].some((a) => !isLand(world, lat + 2.2 * Math.sin(a * DEG), lng + (2.2 * Math.cos(a * DEG)) / Math.cos(lat * DEG)));
    for (let tries = 0, count = 0; tries < 5200 && count < 230; tries++) {
      const lat = Math.asin(random() * 1.78 - 0.82) / DEG, lng = random() * 360 - 180;
      if (!isLand(world, lat, lng) || lat < -56 || lat > 70 || world.codes[world.owners[cellAt(lat, lng)]] === EASTER_ISLAND) continue;
      const s = scaleAt(lat, lng), room = world.room[cellAt(lat, lng)] / s, p = toVec3(lat, lng);
      if (room < 1.5 || !free(p, 6.5)) continue;
      const dry = DRY.some(([a, b, c, d]) => lat > a && lat < b && lng > c && lng < d), west = lng < -30, warm = Math.abs(lat) < 23.5, dice = random();
      // Cacti grow wild in the Americas only, and in the south Easter falls into autumn.
      const kind: Plant | null = dry ? (west ? "cactus" : dice < 0.35 && lat < 36 ? "palm" : null) : lat > 53 ? "fir" : warm ? (byTheSea(lat, lng) ? "palm" : lng > -17 && lng < 51 && (Math.abs(lat) > 4.5 || lng > 31) ? (dice < 0.75 ? "acacia" : "tree") : dice < 0.25 ? "palm" : "tree") : lat < 0 ? "autumn" : dice < 0.4 ? "tree" : dice < 0.62 ? "blossom" : dice < 0.86 ? "tulips" : "fir";
      if (!kind) continue;
      count++;
      add(kind, p, (kind === "tulips" ? 1.15 : 1.3) * (0.85 + random() * 0.35));
    }
    lists.forEach((list, kind) => {
      const crowd = new Crowd(PLANTS[kind](), paints, list.length, { thin: true });
      list.forEach((item, i) => crowd.set(i, this.stand(item.at, rotateAround(northOf(item.at), item.at, item.turn), item.size)));
      this.stage.scene.add(crowd.group);
    });
    // Stone heads around the last egg.
    // They stand along the north coast and look inland, as most of the real ones do.
    ([[0.5, -4.1], [1.6, -3.1], [2.4, -1.9], [2.1, 0.1], [1.4, 1.9], [0.9, 3.8]] as const).forEach(([lat, lng], i) => { const p = toVec3(EASTER.lat + lat, EASTER.lng + lng); this.moai.set(i, this.stand(p, wayTo(p, toVec3(EASTER.lat - 12, EASTER.lng + lng * 0.5)), 0.62)); });
  }

  // ── Every frame ──

  frame(dt: number, time: number) {
    const { sim, options, planet, host } = this;
    // Nothing runs on while the rules or the question before leaving are open.
    const held = host.paused || !!document.querySelector('[role="dialog"]');
    if (this.intro > 0) {
      this.intro = Math.max(0, this.intro - dt);
      if (!this.intro && !this.gone) { this.gone = true; options.onGo(); }
    } else if (!held && this.gone) {
      sim.update(dt, host.autopilot ? host.autopilot(sim) : host.input);
      for (const event of sim.drain()) { this.show(event); options.onEvent(event); }
    }
    const still = held && sim.phase === "play";
    if (!still || this.stopped !== still) this.pose(still ? 0 : dt, time);
    this.stopped = still;
    this.camera(dt, time);
    planet.highlight(sim.phase === "play" && !sim.quest.done && (sim.quest.late || (sim.options.practice && sim.arrowOn)) ? sim.quest.code : null);
    planet.update(dt, time);
    this.bits.update(dt);
    this.updateHud();
  }

  private stepAt(p: Vec3) { return this.scaleOf(p) * DEG; }
  private world3(p: Vec3, up: number) { const { lat, lng } = toLatLng(p); return new THREE.Vector3(...p).multiplyScalar(groundAt(this.world, lat, lng) + up * this.stepAt(p)); }

  private show(event: SimEvent) {
    const calm = this.options.reducedMotion, burst = (p: Vec3, up: number, count: number, colors: readonly string[], more?: Parameters<Bits["burst"]>[4]) => { if (!calm) this.bits.burst(this.world3(p, up), this.stepAt(p), count, colors, more); };
    if (event.type === "arrived") this.host.input.goal = null;
    else if (event.type === "quest") { this.labels.forEach((label) => label.element.remove()); this.labels.clear(); }
    else if (event.type === "hatch") {
      const slot = event.quest.clue === "golden" ? 13 : event.chick.id;
      this.born.set(slot, 0);
      this.pennant(slot, event.chick.code);
      this.host.input.goal = null;
      burst(event.at, 2, 46, CONFETTI);
    } else if (event.type === "wrong") {
      this.spun.set(event.egg.code, 0.6);
      this.shake = calm ? 0 : 1;
      const element = document.createElement("div");
      element.className = "pointer-events-none absolute left-0 top-0 z-[5] whitespace-nowrap rounded-full border-2 border-white bg-rose-700 px-2.5 py-0.5 text-[13px] font-bold text-white shadow-lg";
      element.textContent = this.options.name(event.egg.code);
      this.options.container.append(element);
      this.labels.set(event.egg.code, { element, at: event.egg.at });
      this.host.input.goal = null;
    } else if (event.type === "splash") burst(event.at, 0.3, 16, ["#ffffff", "#bff4f0", "#7fe0e0"], { up: 9, wide: 5, seconds: 0.7, size: 0.5 });
    else if (event.type === "carrot") burst(event.at, 1.5, 18, ["#ff7a1a", "#ffb347", "#3fae49"], { up: 8, seconds: 0.8, size: 0.5 });
    else if (event.type === "snatched") { this.shake = calm ? 0 : 1; burst(event.at, 1.5, 14, ["#ffd23a", "#ffe98f"], { up: 6, seconds: 1, size: 0.45, fall: 9 }); }
    else if (event.type === "rescued") burst(event.at, 2, 26, CONFETTI);
    else if (event.type === "scared" || event.type === "lost") burst(event.at, 0.6, 12, ["#fff3df", "#e9d3b4"], { up: 4, seconds: 0.6, size: 0.6, fall: 6 });
  }

  /** Draws the flag of a new chick. */
  private pennant(id: number, code: string) {
    const pennant = this.pennants[id % this.pennants.length], image = new Image();
    image.decoding = "async";
    image.onload = () => {
      const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
      canvas.width = 180; canvas.height = 120;
      if (!pen) return;
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, 180, 120);
      const fit = Math.max(180 / image.width, 120 / image.height), w = image.width * fit, h = image.height * fit;
      pen.drawImage(image, (180 - w) / 2, (120 - h) / 2, w, h);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.textures.push(texture);
      pennant.show(texture);
    };
    image.src = this.options.flag(code);
  }

  /** @param shown 0–1 how many eggs have popped up */
  private setEggs(shown: number, time: number) {
    const { sim } = this;
    sim.eggs.forEach((egg, i) => {
      const at = clamp(shown * 1.9 - (i / sim.eggs.length) * 0.9, 0, 1), pop = at >= 1 ? 1 : at <= 0 ? 0 : 1 + 2.4 * (at - 1) ** 3 + 1.4 * (at - 1) ** 2, size = (egg.golden ? EGG * 1.45 : EGG) * pop;
      const near = !egg.open && stepsApart(sim.position, egg.at) < 9, spin = this.spun.get(egg.code) ?? 0, shaking = Math.sin(time * 26) * spin * 0.5 + (near || egg.golden ? Math.sin(time * 9 + i) * 0.07 : 0);
      this.nests.set(i, pop ? this.stand(egg.at, null, size) : null);
      this.eggs.set(i, pop && !egg.open ? this.stand(egg.at, null, size, { up: 0.35 * pop, roll: shaking, squash: 1 + Math.sin(time * 3 + i * 1.3) * 0.018 }) : null);
      this.spots.set(16 + i, pop ? this.flat(egg.at, 3.0 * (egg.golden ? 1.4 : 1) * pop) : null);
    });
  }

  private pose(dt: number, time: number) {
    const { sim } = this, moving = sim.phase === "play" ? sim.pace : 0;
    this.spun.forEach((left, code) => { if (left <= 0) this.spun.delete(code); else this.spun.set(code, left - dt); });
    this.setEggs(this.options.reducedMotion ? 1 : clamp((INTRO_SECONDS - this.intro) / (INTRO_SECONDS * 0.62), 0, 1), time);

    // Hops keep a steady rhythm and end on the ground.
    this.hop += (moving * SPEED * (sim.boosting ? 1.35 : 1) * dt) / 7;
    if (moving < 0.05) this.hop = Math.ceil(this.hop - 0.02);
    const partying = sim.phase !== "play", bounce = partying && !this.options.reducedMotion ? Math.abs(Math.sin(time * 5)) : 0;
    if (partying) this.party = Math.min(1, this.party + dt / 1.5);
    const glide = this.party ** 2 * (3 - 2 * this.party), ring = partying && sim.quest.clue === "golden" ? sim.target.at : null, count = sim.chicks.length;
    // At the end the bunny stands next to the golden egg and looks at the player.
    const spot = ring ? between(sim.position, aside(ring, -3.1, -0.6), glide) : sim.position, sea = ring ? this.party < 0.5 && sim.afloat : sim.afloat;
    this.bunny.pose(dt || 1e-4, time, partying ? bounce : this.hop % 1, partying ? bounce * 0.8 : moving, sea);
    this.bunny.group.matrix.copy(this.stand(spot, partying ? south(spot) : sim.heading, BUNNY * (1 - 0.12 * glide)));
    this.spots.set(14, this.flat(spot, sea ? 4.2 : 3.4), sea, sea ? 1 : 1 - 0.35 * Math.sin((this.hop % 1) * Math.PI) * moving);

    for (let i = 0; i < 14; i++) this.poseChick(i, null, time, dt);
    sim.chicks.forEach((chick, i) => {
      let at = chick.at, toward = chick.toward, afloat = chick.afloat;
      if (ring) {
        // The parade sails around the island.
        const turn = (i / Math.max(1, count)) * Math.PI * 2 + (this.options.reducedMotion ? 0 : time * 0.42), goal = aside(ring, 0.6 + 8.7 * Math.cos(turn), -0.5 + 6.1 * Math.sin(turn));
        at = between(chick.at, goal, glide);
        toward = wayTo(goal, aside(ring, 0.6 + 8.7 * Math.cos(turn + 0.1), -0.5 + 6.1 * Math.sin(turn + 0.1)));
        afloat = !isLand(this.world, toLatLng(at).lat, toLatLng(at).lng);
      }
      this.poseChick(chick.id % 14, { code: chick.code, style: chick.style, id: chick.id, at, toward, afloat, move: ring ? 0.8 : chick.waiting ? 0.35 : moving, up: 0 }, time, dt);
    });
    // What was inside the golden egg.
    if (ring) this.poseChick(13, { id: 13, code: EASTER_ISLAND, style: GOLD, at: ring, toward: south(ring), afloat: true, move: this.options.reducedMotion ? 0 : 1, up: 0 }, time, dt, 1.55);
    if (ring && !this.options.reducedMotion && (this.rain -= dt) < 0) { this.rain = 0.55; this.bits.burst(this.world3(ring, 5), this.stepAt(ring), 16, CONFETTI, { up: 13, wide: 9, seconds: 1.7, size: 0.55, fall: 15 }); }
    const { fox } = sim;
    this.fox.group.visible = !!fox;
    if (fox) {
      this.fox.pose(time, fox.state !== "wait");
      this.fox.group.matrix.copy(this.stand(fox.at, fox.toward, 1.28));
      this.spots.set(15, this.flat(fox.at, 3.4));
      if (fox.loot) { const far = 3.1 * this.stepAt(fox.at), c = Math.cos(far), s = Math.sin(far), snout = normalize([fox.at[0] * c + fox.toward[0] * s, fox.at[1] * c + fox.toward[1] * s, fox.at[2] * c + fox.toward[2] * s]); this.poseChick(fox.loot.id % 14, { ...fox.loot, at: snout, toward: rotateAround(fox.toward, fox.at, 1.4), afloat: false, move: 1, up: 1.7 }, time, dt); }
    } else this.spots.set(15, null);

    sim.carrots.forEach((carrot, i) => {
      const there = carrot.back <= 0 && this.intro < INTRO_SECONDS * 0.6;
      this.carrots.set(i, there ? this.stand(carrot.at, rotateAround(northOf(carrot.at), carrot.at, time * 1.6 + i), 1.05, { up: 0.7 + Math.sin(time * 2.4 + i) * 0.35, lean: LEAN * 1.3 }) : null);
      this.spots.set(16 + sim.eggs.length + i, there ? this.flat(carrot.at, 1.9) : null, false, 0.8);
    });

    const { goal } = this.host.input;
    this.goal.visible = !!goal && sim.phase === "play";
    if (goal) this.goal.matrix.copy(this.flat(goal, 2.6, undefined, 0.3));
    this.arrow.visible = sim.arrowOn;
    if (sim.arrowOn) {
      const { at } = sim.target, way = wayTo(sim.position, at), gap = stepsApart(sim.position, at), far = Math.min(Math.max(3.4, gap - 4), 6.4 + (this.options.reducedMotion ? 0 : Math.sin(time * 6) * 0.5)) * this.stepAt(sim.position), c = Math.cos(far), s = Math.sin(far), p = sim.position;
      this.arrow.matrix.copy(this.flat(normalize([p[0] * c + way[0] * s, p[1] * c + way[1] * s, p[2] * c + way[2] * s]), 1.5, way, 0.5));
    }
  }

  private poseChick(slot: number, chick: { id: number; code: string; style: number; at: Vec3; toward: Vec3; afloat: boolean; move: number; up: number } | null, time: number, dt: number, grow = 1) {
    const pennant = this.pennants[slot];
    if (!chick) { for (const crowd of [this.chicks, this.hats, this.boats, this.sticks]) crowd.set(slot, null); this.spots.set(slot, null); pennant.mesh.visible = false; return; }
    const age = Math.min(1, (this.born.get(chick.id) ?? 1) + dt / 0.7), jump = Math.sin(age * Math.PI) * 3.4, size = grow * CHICK * (age >= 1 ? 1 : 1 + 2.4 * (age - 1) ** 3 + 1.4 * (age - 1) ** 2);
    this.born.set(chick.id, age);
    const beat = time * (chick.move > 0.5 ? 15 : 7) + chick.id * 1.9, bounce = chick.afloat || this.options.reducedMotion && this.sim.phase !== "play" ? 0 : Math.abs(Math.sin(beat)) * 0.75 * chick.move, bob = chick.afloat ? Math.sin(time * 3 + chick.id) * 0.14 : 0;
    const up = chick.up + jump + bounce + bob, body = this.stand(chick.at, chick.toward, size, { up: up + (chick.afloat ? 0.15 : 0), roll: Math.sin(beat) * 0.12 * chick.move, squash: 1 + (bounce - 0.3) * 0.1 }, this.tall);
    this.chicks.set(slot, body);
    this.hats.style(slot, chick.style);
    this.boats.style(slot, chick.style);
    // The hat is the tip of its own egg, moved from the egg's place onto the head.
    this.hats.set(slot, this.matrix.copy(body).multiply(HAT));
    this.sticks.set(slot, this.matrix.copy(body).multiply(STICK));
    this.boats.set(slot, chick.afloat && !chick.up ? this.matrix.copy(body).multiply(BOAT) : null);
    this.spots.set(slot, chick.up ? null : this.flat(chick.at, chick.afloat ? 2.9 : 2.3), chick.afloat, 0.9);
    const map = pennant.mesh.material.uniforms.uFlag.value;
    pennant.mesh.visible = !!map;
    if (!map) return;
    // From the top of the stick towards the right side of the screen, whichever way the chick looks.
    const top = POLE.clone().applyMatrix4(this.matrix.copy(body).multiply(STICK)), e = eastOf(chick.at), n = northOf(chick.at), h = size * this.stepAt(chick.at), c = Math.cos(LEAN), k = Math.sin(LEAN), p = chick.at;
    const x = e, y: Vec3 = [p[0] * k * 0.4 + n[0], p[1] * k * 0.4 + n[1], p[2] * k * 0.4 + n[2]], up3 = normalize([p[0] * c + y[0] * k * 1.6, p[1] * c + y[1] * k * 1.6, p[2] * c + y[2] * k * 1.6]), z = cross(x, up3);
    pennant.mesh.matrix.set(x[0] * h, up3[0] * h, z[0] * h, top.x, x[1] * h, up3[1] * h, z[1] * h, top.y, x[2] * h, up3[2] * h, z[2] * h, top.z, 0, 0, 0, 1);
  }

  private camera(dt: number, time: number) {
    const { sim, stage } = this, { camera } = stage, tan = Math.tan((FOV / 2) * DEG), aspect = stage.width / stage.height;
    const zoom = this.options.reducedMotion ? 1 : 1 - (this.intro / INTRO_SECONDS), ease = zoom < 0.3 ? 0 : ((t) => t * t * (3 - 2 * t))((zoom - 0.3) / 0.7);
    if (sim.phase !== "play") this.golden = Math.min(1, this.golden + dt / 1.8);
    const near = this.golden * this.golden * (3 - 2 * this.golden);
    // Look a little ahead, and at the last egg once it is open.
    const step = this.stepAt(sim.position), lead = sim.phase === "play" ? 5 * sim.pace * step : 0, heart = sim.phase !== "play" && sim.quest.clue === "golden" ? sim.target.at : sim.position;
    const want = normalize([heart[0] + sim.heading[0] * lead, heart[1] + sim.heading[1] * lead, heart[2] + sim.heading[2] * lead]);
    if (angleBetween(this.look, want) > 0.6) this.look = want;
    // The bunny itself is followed at once, only the look ahead is soft.
    this.look = normalize(this.look.map((value, i) => damp(value, want[i], 5.5, dt || 1e-4)) as Vec3);
    this.scale = damp(this.scale, this.scaleOf(sim.position), 3, dt || 1e-4);
    const wide = Math.max(1.62, 0.53 / (tan * aspect)), close = Math.max(0.92, 0.2 / (tan * aspect)), play = (wide + (close - wide) * near) * this.scale, far = 1.32 / Math.sin(Math.atan(tan * Math.min(1, aspect))) - 1;
    const height = far + (play - far) * ease, tilt = (TILT + near * 9 * DEG) * ease, up = this.look, north = northOf(up), east = eastOf(up);
    const jolt = this.shake > 0 ? Math.sin(time * 70) * this.shake * 0.35 * step : 0;
    this.shake = Math.max(0, this.shake - dt * 4);
    const c = Math.cos(tilt) * height, s = Math.sin(tilt) * height, aim = ease * (1 + LIFT * this.scale);
    camera.position.set(up[0] * (aim + c) - north[0] * s + east[0] * jolt, up[1] * (aim + c) - north[1] * s + east[1] * jolt, up[2] * (aim + c) - north[2] * s + east[2] * jolt);
    if (ease < 1) camera.position.addScaledVector(new THREE.Vector3(...up), 1 - aim);
    camera.up.set(north[0], north[1], north[2]);
    camera.lookAt(up[0] * aim, up[1] * aim, up[2] * aim);
    camera.near = Math.max(0.01, height * 0.12);
    camera.far = height + 3;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.planet.shared.uSun.value.set(...up).multiplyScalar(0.8).addScaledVector(new THREE.Vector3(...east), -0.52).addScaledVector(new THREE.Vector3(...north), 0.2).normalize();
    // Pipes of icing keep their width on the screen.
    this.planet.shared.uPixel.value = ((2 * height * tan) / stage.height / Math.max(0.3, this.scale)) * Math.max(1, stage.height / 900) * (1 + (1 - ease) * 0.4);
  }

  private updateHud() {
    const { sim, stage, options } = this, { hud } = options, { quest } = sim, percent = ({ lat, lng }: { lat: number; lng: number }) => `translate(${((lng + 180) / 360) * 100}cqw, ${((MAP_TOP - lat) / (MAP_TOP - MAP_BOTTOM)) * 100}cqh)`;
    const left = Number.isFinite(quest.time) ? clamp(quest.left / quest.time, 0, 1) : 1;
    if (hud.time) { hud.time.style.transform = `scaleX(${left})`; hud.time.toggleAttribute("data-low", left < 0.25); }
    if (hud.crack) hud.crack.style.strokeDashoffset = `${left}`;
    if (hud.here) hud.here.style.transform = percent(sim.place);
    if (hud.there) { const on = sim.arrowOn; hud.there.style.opacity = on ? "1" : "0"; if (on) hud.there.style.transform = percent(toLatLng(sim.target.at)); }
    const { lat, lng } = sim.place, place = ownerAt(this.world, lat, lng);
    if (place !== this.place) { this.place = place; options.onPlace(place); }
    // Below the nest, so that the bunny stays in view.
    this.labels.forEach(({ element, at }) => {
      const p = stage.project(this.world3(at, 0).toArray());
      element.style.opacity = p.hidden ? "0" : "1";
      element.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y) + 28}px) translate(-50%, -50%)`;
    });
    if (hud.fox) {
      const { fox } = sim, { width, height } = stage, p = fox && fox.state !== "flee" ? stage.project(this.world3(fox.at, 2).toArray()) : null;
      const away = !!p && (p.hidden || p.x < 14 || p.x > width - 14 || p.y < 130 || p.y > height - 14);
      hud.fox.style.opacity = away ? "1" : "0";
      if (away) {
        const way = wayTo(sim.position, fox!.at), home = stage.project(sim.position), x = dot(way, eastOf(sim.position)), y = -dot(way, northOf(sim.position)) * Math.cos(TILT);
        const reach = Math.min((x > 0 ? width - 38 - home.x : home.x - 38) / Math.max(1e-3, Math.abs(x)), (y > 0 ? height - 128 - home.y : home.y - 232) / Math.max(1e-3, Math.abs(y)));
        hud.fox.style.transform = `translate(${Math.round(home.x + x * reach)}px, ${Math.round(home.y + y * reach)}px)`;
        hud.fox.style.setProperty("--turn", `${Math.atan2(y, x).toFixed(2)}rad`);
      }
    }
  }

  dispose() {
    this.labels.forEach((label) => label.element.remove());
    this.textures.forEach((texture) => texture.dispose());
  }
}


/** Towards the camera. */
const south = (p: Vec3): Vec3 => { const n = northOf(p); return [-n[0], -n[1], -n[2]]; };
/** A place some degrees east and north of another one. */
const aside = (p: Vec3, east: number, north: number): Vec3 => { const e = eastOf(p), n = northOf(p), x = Math.tan(east * DEG), y = Math.tan(north * DEG); return normalize([p[0] + e[0] * x + n[0] * y, p[1] + e[1] * x + n[1] * y, p[2] + e[2] * x + n[2] * y]); };
const between = (a: Vec3, b: Vec3, t: number): Vec3 => normalize([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);

/** Draws the world for the little map: land in its icing colours. */
export function drawMap(canvas: HTMLCanvasElement, world: World, colours: readonly string[]) {
  const w = 360, h = MAP_TOP - MAP_BOTTOM, pen = canvas.getContext("2d");
  canvas.width = w; canvas.height = h;
  if (!pen) return;
  const image = pen.createImageData(w, h), rgb = colours.map((c) => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lat = MAP_TOP - y - 0.5, lng = x - 179.5;
    if (!isLand(world, lat, lng)) continue;
    image.data.set([...rgb[world.tints[world.owners[cellAt(lat, lng)]] % rgb.length], 255], (y * w + x) * 4);
  }
  pen.putImageData(image, 0, 0);
}

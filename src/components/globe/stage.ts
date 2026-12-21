import * as THREE from "three";
import type { Vec3 } from "./math";

export class WebGLUnavailableError extends Error {}

export interface StageOptions {
  container: HTMLElement;
  fov?: number;
  near?: number;
  far?: number;
  /** Called before every rendered frame; dt is in seconds and capped at 50 ms. */
  onFrame: (dt: number, time: number) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/**
 * Renderer, camera and frame loop shared by the globe games. Caps the pixel ratio,
 * lowers it further when frames stay slow, sleeps while the tab is hidden and frees
 * every GPU resource in dispose().
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly container: HTMLElement;
  width = 1;
  height = 1;
  private insets = { top: 0, bottom: 0 };
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private lost = false;
  private disposed = false;
  private ratio: number;
  private slow = 0;
  private frames = 0;
  private observer: ResizeObserver;
  private readonly tmp = new THREE.Vector3();

  constructor(private readonly options: StageOptions) {
    this.container = options.container;
    const deviceRatio = window.devicePixelRatio || 1;
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: deviceRatio < 2.5, powerPreference: "high-performance", alpha: false });
    } catch (error) {
      throw new WebGLUnavailableError(error instanceof Error ? error.message : "WebGL unavailable");
    }
    this.ratio = Math.min(2, deviceRatio);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setClearColor(0x04060e, 1);
    this.camera = new THREE.PerspectiveCamera(options.fov ?? 40, 1, options.near ?? 0.01, options.far ?? 60);
    const canvas = this.renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
    canvas.setAttribute("aria-hidden", "true");
    this.container.prepend(canvas);
    canvas.addEventListener("webglcontextlost", this.handleLost);
    canvas.addEventListener("webglcontextrestored", this.handleRestored);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(this.container);
    this.resize();
  }

  /** Pixels covered by panels; the globe centres itself in what is left. */
  setInsets(top: number, bottom: number) {
    if (top === this.insets.top && bottom === this.insets.bottom) return;
    this.insets = { top, bottom };
    this.applyView();
  }

  /** Vertical centre of the free area, in CSS pixels. */
  get centerY() { return (this.height + this.insets.top - this.insets.bottom) / 2; }
  get freeHeight() { return Math.max(80, this.height - this.insets.top - this.insets.bottom); }

  start() {
    this.running = true;
    this.schedule();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** CSS-pixel position of a world point, and whether the unit globe hides it. */
  project(point: Vec3): { x: number; y: number; hidden: boolean } {
    const c = this.camera.position;
    // Hidden when the segment camera → point enters the globe before reaching the point.
    const d = [point[0] - c.x, point[1] - c.y, point[2] - c.z], len = Math.hypot(d[0], d[1], d[2]);
    const b = (c.x * d[0] + c.y * d[1] + c.z * d[2]) / len, h = b * b - (c.lengthSq() - 0.995 * 0.995);
    const hidden = h > 0 && -b - Math.sqrt(h) < len - 0.004 && -b > 0;
    this.tmp.set(point[0], point[1], point[2]).project(this.camera);
    return { x: ((this.tmp.x + 1) / 2) * this.width, y: ((1 - this.tmp.y) / 2) * this.height, hidden: hidden || this.tmp.z > 1 };
  }

  /** World-space ray through a client position. */
  ray(clientX: number, clientY: number): { origin: Vec3; direction: Vec3 } {
    const rect = this.container.getBoundingClientRect();
    this.tmp.set(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2, 0.5).unproject(this.camera);
    const { x, y, z } = this.camera.position;
    return { origin: [x, y, z], direction: [this.tmp.x - x, this.tmp.y - y, this.tmp.z - z] };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.observer.disconnect();
    document.removeEventListener("visibilitychange", this.handleVisibility);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("webglcontextlost", this.handleLost);
    canvas.removeEventListener("webglcontextrestored", this.handleRestored);
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }

  private resize = () => {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(this.width, this.height, false);
    this.applyView();
  };

  private applyView() {
    this.camera.aspect = this.width / this.height;
    this.camera.setViewOffset(this.width, this.height, 0, (this.insets.bottom - this.insets.top) / 2, this.width, this.height);
  }

  private schedule() {
    if (this.raf || !this.running || this.lost || this.disposed || document.hidden) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = this.last ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;
    const dt = Math.min(0.05, raw);
    this.time += dt;
    this.govern(raw);
    this.options.onFrame(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  };

  /** Drops the resolution one step when more than half of 90 frames miss 36 fps. */
  private govern(raw: number) {
    this.frames++;
    if (raw > 1 / 36) this.slow++;
    if (this.frames < 90) return;
    if (this.slow > 45 && this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio - 0.35);
      this.renderer.setPixelRatio(this.ratio);
      this.renderer.setSize(this.width, this.height, false);
    }
    this.frames = 0;
    this.slow = 0;
  }

  private handleVisibility = () => {
    if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; } else this.schedule();
  };
  private handleLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.options.onContextLost?.();
  };
  private handleRestored = () => {
    this.lost = false;
    this.options.onContextRestored?.();
    this.schedule();
  };
}

/** Frees geometries, materials and every texture referenced by a uniform or material slot. */
export function disposeTree(root: THREE.Object3D) {
  const seen = new Set<{ dispose: () => void }>();
  const free = (thing: unknown) => {
    if (thing && typeof (thing as { dispose?: unknown }).dispose === "function") seen.add(thing as { dispose: () => void });
  };
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    free(mesh.geometry);
    if ((object as THREE.InstancedMesh).isInstancedMesh) free(object);
    for (const material of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
      free(material);
      for (const value of Object.values(material)) if ((value as THREE.Texture)?.isTexture) free(value);
      for (const uniform of Object.values((material as THREE.ShaderMaterial).uniforms ?? {})) if ((uniform?.value as THREE.Texture)?.isTexture) free(uniform.value);
    }
  });
  seen.forEach((thing) => thing.dispose());
  root.clear();
}

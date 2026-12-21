import { clamp, damp, raySphere, toLatLng, toVec3, wrapLng, type LatLng } from "./math";
import type { Stage } from "./stage";

const RAD = Math.PI / 180;

/**
 * Finger, mouse and wheel control for looking at the globe from outside:
 * drag with inertia, pinch or wheel zoom, tap to pick a coordinate.
 */
export class Orbit {
  lat: number;
  lng: number;
  distance: number;
  readonly minDistance = 1.16;
  enabled = true;
  /** Keeps the whole globe in view while the free area changes, until the player takes over. */
  fitGlobe = false;
  onTap?: (point: LatLng) => void;
  onInteract?: () => void;
  private vLat = 0;
  private vLng = 0;
  private targetDistance: number;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private lastMove = 0;
  private pinch = 0;
  private flight: { from: { lat: number; lng: number; distance: number }; to: { lat: number; lng: number; distance: number }; t: number; duration: number; hop: number } | null = null;
  private readonly canvas: HTMLCanvasElement;

  constructor(private readonly stage: Stage, start: LatLng) {
    this.lat = start.lat;
    this.lng = start.lng;
    this.distance = this.targetDistance = this.homeDistance;
    this.canvas = stage.renderer.domElement;
    this.canvas.addEventListener("pointerdown", this.down);
    this.canvas.addEventListener("pointermove", this.move);
    this.canvas.addEventListener("pointerup", this.up);
    this.canvas.addEventListener("pointercancel", this.cancel);
    this.canvas.addEventListener("wheel", this.wheel, { passive: false });
  }

  /** Distance at which the whole globe fits the free area. */
  get homeDistance(): number {
    const half = Math.tan((this.stage.camera.fov / 2) * RAD);
    const fit = Math.min(this.stage.freeHeight, this.stage.width) / this.stage.height;
    return 1.04 / Math.sin(Math.atan(half * fit));
  }

  get flying() { return this.flight !== null; }

  zoomBy(factor: number) {
    this.flight = null;
    this.fitGlobe = false;
    this.targetDistance = clamp(1 + (this.targetDistance - 1) * factor, this.minDistance, this.homeDistance * 1.05);
    this.onInteract?.();
  }

  /** Turns the globe by a share of the visible width, for keys. */
  nudge(dx: number, dy: number) {
    this.flight = null;
    const step = clamp((this.distance - 1) * 9, 0.6, 16);
    this.vLng = clamp(this.vLng + dx * step * 3.2, -170, 170);
    this.vLat = clamp(this.vLat + dy * step * 3.2, -120, 120);
    this.onInteract?.();
  }

  flyTo(point: LatLng, distance = this.distance, seconds = 1.2) {
    this.fitGlobe = false;
    const to = { lat: clamp(point.lat, -86, 86), lng: point.lng, distance: Math.max(this.minDistance, distance) };
    this.vLat = this.vLng = 0;
    if (seconds <= 0) {
      this.lat = to.lat; this.lng = to.lng; this.distance = this.targetDistance = to.distance;
      this.flight = null;
      this.apply();
      return;
    }
    // Long moves pull back a little on the way.
    const span = Math.hypot(wrapLng(to.lng - this.lng) * Math.cos(this.lat * RAD), to.lat - this.lat) / 180;
    this.flight = { from: { lat: this.lat, lng: this.lng, distance: this.distance }, to, t: 0, duration: seconds, hop: Math.min(1.1, span * 1.6) };
  }

  /** Stops any drift at once. */
  halt() { this.vLat = this.vLng = 0; this.flight = null; }

  pick(clientX: number, clientY: number): LatLng | null {
    const { origin, direction } = this.stage.ray(clientX, clientY);
    const hit = raySphere(origin, direction);
    return hit ? toLatLng(hit) : null;
  }

  update(dt: number) {
    const home = this.homeDistance;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.lat = f.from.lat + (f.to.lat - f.from.lat) * e;
      this.lng = wrapLng(f.from.lng + wrapLng(f.to.lng - f.from.lng) * e);
      this.distance = f.from.distance + (f.to.distance - f.from.distance) * e + Math.sin(Math.PI * e) * f.hop;
      this.targetDistance = this.distance;
      if (f.t >= 1) { this.flight = null; this.targetDistance = f.to.distance; }
    } else {
      if (this.pointers.size === 0) {
        this.lng = wrapLng(this.lng + this.vLng * dt);
        this.lat += this.vLat * dt;
        this.vLng = damp(this.vLng, 0, 3.4, dt);
        this.vLat = damp(this.vLat, 0, 3.4, dt);
      }
      this.targetDistance = this.fitGlobe ? home : Math.min(this.targetDistance, home * 1.05);
      this.distance = damp(this.distance, this.targetDistance, 11, dt);
    }
    this.lat = clamp(this.lat, -86, 86);
    this.apply();
  }

  dispose() {
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.cancel);
    this.canvas.removeEventListener("wheel", this.wheel);
  }

  private apply() {
    const [x, y, z] = toVec3(this.lat, this.lng, this.distance);
    this.stage.camera.position.set(x, y, z);
    this.stage.camera.lookAt(0, 0, 0);
    this.stage.camera.updateMatrixWorld();
  }

  /** Degrees of globe per pixel, so the ground stays under the finger. */
  private get degreesPerPixel() {
    return Math.min(0.42, ((this.distance - 1) * 2 * Math.tan((this.stage.camera.fov / 2) * RAD)) / this.stage.height / RAD) * 1.08;
  }

  private down = (event: PointerEvent) => {
    if (!this.enabled || event.button > 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 1) this.moved = 0; else this.moved = 99;
    this.pinch = 0;
    this.vLat = this.vLng = 0;
    this.flight = null;
  };

  private move = (event: PointerEvent) => {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.moved < 7) return;
    this.onInteract?.();
    const share = 1 / this.pointers.size, k = this.degreesPerPixel * share;
    const turn = (-dx * k) / Math.max(0.3, Math.cos(this.lat * RAD)), tilt = dy * k;
    this.lng = wrapLng(this.lng + turn);
    this.lat = clamp(this.lat + tilt, -86, 86);
    const dt = clamp((event.timeStamp - this.lastMove) / 1000, 0.004, 0.1);
    this.lastMove = event.timeStamp;
    this.vLng = this.vLng * 0.6 + (turn / dt) * 0.4;
    this.vLat = this.vLat * 0.6 + (tilt / dt) * 0.4;
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()], spread = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch > 0) {
        this.targetDistance = clamp(1 + (this.targetDistance - 1) * (this.pinch / Math.max(20, spread)), this.minDistance, this.homeDistance * 1.05);
        this.distance = this.targetDistance;
        this.fitGlobe = false;
      }
      this.pinch = spread;
    }
  };

  private up = (event: PointerEvent) => {
    if (!this.pointers.delete(event.pointerId)) return;
    this.pinch = 0;
    if (event.timeStamp - this.lastMove > 90 || this.moved >= 99 && this.pointers.size > 0) this.vLat = this.vLng = 0;
    this.vLng = clamp(this.vLng, -260, 260);
    this.vLat = clamp(this.vLat, -160, 160);
    if (this.enabled && this.moved < 7 && this.pointers.size === 0) {
      this.vLat = this.vLng = 0;
      const point = this.pick(event.clientX, event.clientY);
      if (point) this.onTap?.(point);
    }
  };

  private cancel = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
    this.pinch = 0;
  };

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (!this.enabled) return;
    this.zoomBy(Math.exp(clamp(event.deltaY * (event.deltaMode === 1 ? 24 : 1), -240, 240) * 0.0022));
  };
}

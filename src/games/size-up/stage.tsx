"use client";

import { useEffect, useRef } from "react";
import { ringsBounds, sizeShape, fillLevels, type Rings, type SizeRound } from "./generator";

/**
 * Canvas stage. Both shapes always share one scale: first the scale of a
 * Mercator world map, after the reveal a common equal-area scale. Dragging
 * lifts the small shape but never resizes it. While the player guesses, the
 * large country is cut into that many slices of equal area, and the lowest
 * one shows how much room a single copy would take.
 */

export type StagePhase = "play" | "reveal";

interface StageProps {
  round: SizeRound;
  phase: StagePhase;
  /** The player's guess: slices of the large country at first, a marker line once the shapes are at true size. */
  guess: number;
  guessLabel: string;
  /** Printed on the large country, as on a map. */
  largeName: string;
  skip: boolean;
  reducedMotion: boolean;
  label: string;
  onTrueSize: () => void;
  /** Copies poured in so far (0 … ratio). */
  onCount: (value: number) => void;
  onDone: () => void;
}

const MORPH_MS = 1150;
const ZOOM_MS = 650;
const FLIGHT_MS = 520;
const EXTRUDE = 9;
/** Room for the chips above the shapes. */
const TOP = 44;
/** More slices than this would only blur; the lowest one is still shown. */
const MAX_SLICES = 16;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Palette { sea0: string; sea1: string; grid: string; land0: string; land1: string; side: string; edge: string; fillA: string; fillB: string; line: string; ink: string; chip: string; name: string; slice: string; cut: string }
const LIGHT: Palette = { sea0: "#cfe9f8", sea1: "#a5d3ec", grid: "rgba(12,84,122,.16)", land0: "#7fdc9c", land1: "#2fa866", side: "#1c7a4a", edge: "#e9fff1", fillA: "#ffc53d", fillB: "#ffa51f", line: "rgba(120,53,15,.45)", ink: "#451a03", chip: "#ffffff", name: "rgba(4,58,34,.72)", slice: "rgba(255,255,255,.42)", cut: "rgba(255,255,255,.7)" };
const DARK: Palette = { sea0: "#12344c", sea1: "#081827", grid: "rgba(150,215,250,.13)", land0: "#4cc988", land1: "#17764d", side: "#0b4630", edge: "#c9ffe2", fillA: "#ffc53d", fillB: "#f59a13", line: "rgba(69,26,3,.55)", ink: "#451a03", chip: "#fff7e6", name: "rgba(2,32,20,.78)", slice: "rgba(255,255,255,.3)", cut: "rgba(255,255,255,.5)" };

function tracePath(from: Rings, to: Rings, t: number, k: number): Path2D {
  const path = new Path2D();
  for (let r = 0; r < from.length; r++) {
    const a = from[r], b = to[r];
    for (let i = 0; i < a.length; i += 2) {
      const x = mix(a[i], b[i], t) * k, y = mix(a[i + 1], b[i + 1], t) * k;
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    path.closePath();
  }
  return path;
}

export function SizeStage(props: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  const api = useRef<{ wake: () => void; nudge: (dx: number, dy: number) => void; reveal: () => void; finish: () => void } | null>(null);
  const { round, phase, skip, reducedMotion } = props;

  useEffect(() => { live.current = props; });

  useEffect(() => {
    const element = canvasRef.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const canvas = element, context = ctx;
    const A = sizeShape(round.small.cca3), B = sizeShape(round.large.cca3);
    const levels = fillLevels(B.trueSize), mapLevels = fillLevels(B.mercator);
    const font = getComputedStyle(canvas).fontFamily;
    const aM = ringsBounds(A.mercator), bM = ringsBounds(B.mercator), aT = ringsBounds(A.trueSize), bT = ringsBounds(B.trueSize);
    const copies = Math.ceil(round.ratio - 1e-9);
    const pourMs = Math.min(3400, 700 + copies * 150);
    const gap = copies > 1 ? (pourMs - FLIGHT_MS) / (copies - 1) : 0;

    let width = 0, height = 0, dpr = 1, frame = 0, last = 0;
    let kMap = 1, kTrue = 1;
    const pos = { x: 0, y: 0 }, target = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
    let dragging: { id: number; dx: number; dy: number } | null = null;
    let lift = 0, revealAt = 0, trueSent = false, doneSent = false, placed = false, sentCount = -1, disposed = false, hinted = 0;
    let sticker: HTMLCanvasElement | null = null;
    const flag = new Image();
    let flagReady = false;
    flag.onload = () => { flagReady = true; sticker = null; wake(); };
    flag.src = `/flags-true/${round.small.flag.toLowerCase()}.svg`;

    const home = () => ({
      x: Math.max(12 + (aM.width * kMap) / 2, width * 0.24),
      y: Math.min(height - 16 - (aM.height * kMap) / 2, height * 0.76),
    });
    const tray = () => ({ x: Math.max(14 + (aT.width * kTrue) / 2, 40), y: height - 18 - (aT.height * kTrue) / 2 });

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.round(rect.width), nextHeight = Math.round(rect.height);
      if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
      const fx = width ? pos.x / width : 0, fy = height ? pos.y / height : 0;
      width = nextWidth; height = nextHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = width * dpr; canvas.height = height * dpr;
      const room = height - TOP - EXTRUDE;
      const fit = (b: { width: number; height: number }, w: number, h: number) => Math.min((width * w) / b.width, (room * h) / b.height);
      kMap = Math.min(fit(bM, 0.84, 0.84), fit(aM, 0.7, 0.72));
      kTrue = Math.min(fit(bT, 0.88, 0.88), fit(aT, 0.88, 0.88));
      if (!placed) { Object.assign(target, home()); pos.x = target.x; pos.y = reducedMotion ? target.y : target.y + 60; placed = true; }
      else { pos.x = target.x = fx * width; pos.y = target.y = fy * height; }
      sticker = null;
      wake();
    }

    function drawFlagShape(target2d: CanvasRenderingContext2D, path: Path2D, w: number, h: number) {
      target2d.save();
      target2d.clip(path, "evenodd");
      if (flagReady && flag.naturalWidth) {
        const cover = Math.max(w / flag.naturalWidth, h / flag.naturalHeight);
        const fw = flag.naturalWidth * cover, fh = flag.naturalHeight * cover;
        target2d.drawImage(flag, -fw / 2, -fh / 2, fw, fh);
      } else { target2d.fillStyle = "#f97316"; target2d.fillRect(-w, -h, w * 2, h * 2); }
      target2d.restore();
      target2d.lineJoin = "round";
      target2d.strokeStyle = "#ffffff"; target2d.lineWidth = Math.min(3, 1 + w / 40); target2d.stroke(path);
      target2d.strokeStyle = "rgba(15,23,42,.7)"; target2d.lineWidth = 1; target2d.stroke(path);
    }

    function makeSticker() {
      const w = aT.width * kTrue + 10, h = aT.height * kTrue + 10;
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.ceil(w * dpr)); off.height = Math.max(1, Math.ceil(h * dpr));
      const c = off.getContext("2d")!;
      c.scale(dpr, dpr); c.translate(w / 2, h / 2);
      drawFlagShape(c, tracePath(A.trueSize, A.trueSize, 0, kTrue), w - 10, h - 10);
      return off;
    }

    function draw(now: number) {
      const p = document.documentElement.classList.contains("dark") ? DARK : LIGHT;
      const t = revealAt ? now - revealAt : 0;
      const morph = revealAt ? ease(clamp01(t / MORPH_MS)) : 0;
      const zoom = revealAt ? ease(clamp01((t - MORPH_MS) / ZOOM_MS)) : 0;
      const pour = revealAt ? t - MORPH_MS - ZOOM_MS : -1;
      const k = mix(kMap, kTrue, zoom);
      const c = context;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sea = c.createLinearGradient(0, 0, 0, height);
      sea.addColorStop(0, p.sea0); sea.addColorStop(1, p.sea1);
      c.fillStyle = sea; c.fillRect(0, 0, width, height);
      // Graticule: spacing grows polewards on the Mercator map and evens out at true scale.
      c.strokeStyle = p.grid; c.lineWidth = 1; c.beginPath();
      for (let i = 0; i <= 9; i++) {
        const lat = i * 9;
        const merc = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.log(Math.tan(Math.PI / 4 + (81 * Math.PI) / 360));
        const y = height * (1 - mix(merc, i / 9, morph));
        c.moveTo(0, y); c.lineTo(width, y);
      }
      for (let i = 1; i < 9; i++) { c.moveTo((width * i) / 9, 0); c.lineTo((width * i) / 9, height); }
      c.stroke();

      // Large country: a slab with a lit top.
      const bx = mix(mix(width * 0.56, width * 0.52, morph), width / 2, zoom), by = TOP + (height - TOP - EXTRUDE) * mix(0.47, 0.5, zoom);
      const bPath = tracePath(B.mercator, B.trueSize, morph, k);
      const bh = mix(bM.height, bT.height, morph) * k;
      c.save(); c.translate(bx, by);
      c.save(); c.shadowColor = "rgba(2,20,40,.35)"; c.shadowBlur = 18 * dpr; c.shadowOffsetY = 14 * dpr; c.fillStyle = p.side; c.translate(0, EXTRUDE); c.fill(bPath, "evenodd"); c.restore();
      c.fillStyle = p.side;
      for (let i = EXTRUDE; i > 0; i -= 1.5) { c.save(); c.translate(0, i); c.fill(bPath, "evenodd"); c.restore(); }
      const land = c.createLinearGradient(0, -bh / 2, 0, bh / 2);
      land.addColorStop(0, p.land0); land.addColorStop(1, p.land1);
      c.fillStyle = land; c.fill(bPath, "evenodd");

      // The guess as slices of equal area. They fade as soon as the true size appears.
      const guessed = live.current.guess, slices = 1 - clamp01(t / 260);
      if (slices > 0 && guessed > 1) {
        const left = bM.x0 * kMap - 4, w = bM.width * kMap + 8, bottom = bM.y1 * kMap;
        c.save(); c.globalAlpha = slices; c.clip(bPath, "evenodd");
        const first = mapLevels(1 / guessed) * kMap;
        c.fillStyle = p.slice; c.fillRect(left, first, w, bottom - first + 1);
        c.strokeStyle = p.cut; c.lineWidth = 1.5; c.beginPath();
        for (let i = 1; i < guessed - 1e-9 && (guessed <= MAX_SLICES || i === 1); i++) {
          const y = mapLevels(i / guessed) * kMap;
          c.moveTo(left, y); c.lineTo(left + w, y);
        }
        c.stroke(); c.restore();
      }
      if (slices > 0) {
        const bw = bM.width * kMap;
        let size = Math.min(30, bw / 5);
        c.font = `700 ${size}px ${font}`;
        const text = live.current.largeName, tw = c.measureText(text).width;
        if (tw > bw * 0.74) size *= (bw * 0.74) / tw;
        if (size >= 11) {
          c.save(); c.globalAlpha = slices; c.clip(bPath, "evenodd");
          c.font = `700 ${size}px ${font}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = p.name;
          c.fillText(text, 0, 0); c.restore();
        }
      }

      let landed = 0;
      if (pour >= 0) {
        // Smooth level: each landing copy raises the fill by exactly its own area.
        const progress = pour < FLIGHT_MS ? 0 : gap ? clamp01((pour - FLIGHT_MS) / (gap * (copies - 1) + 260)) * copies : clamp01((pour - FLIGHT_MS) / 420) * copies;
        landed = Math.min(round.ratio, progress);
        const level = (share: number) => levels(share) * kTrue;
        c.save(); c.clip(bPath, "evenodd");
        const left = (bT.x0 * kTrue) - 4, w = bT.width * kTrue + 8;
        for (let i = 0; i < Math.ceil(landed - 1e-9); i++) {
          const y0 = level(i / round.ratio), y1 = level(Math.min(landed, i + 1) / round.ratio);
          c.fillStyle = i % 2 ? p.fillB : p.fillA;
          c.fillRect(left, y1, w, y0 - y1 + 0.6);
          if (y0 - y1 > 3) { c.fillStyle = p.line; c.fillRect(left, y1, w, 1); }
        }
        const top = level(landed / round.ratio);
        if (landed > 0 && landed < round.ratio) {
          c.fillStyle = "#fff3c4"; c.beginPath(); c.moveTo(left, top + 5);
          for (let x = 0; x <= w; x += 6) c.lineTo(left + x, top + Math.sin(x / 13 + now / 90) * 2.4);
          c.lineTo(left + w, top + 5); c.fill();
        }
        c.restore();
      }
      c.lineJoin = "round"; c.strokeStyle = p.edge; c.lineWidth = 1.6; c.stroke(bPath);

      const g = live.current.guess;
      if (pour >= 0 && g < round.ratio) {
        const y = levels(g / round.ratio) * kTrue;
        const x0 = Math.max(-bx + 8, bT.x0 * kTrue - 10), x1 = Math.min(width - bx - 8, bT.x1 * kTrue + 10);
        c.globalAlpha = clamp01(pour / 250);
        c.strokeStyle = p.ink; c.lineWidth = 4; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
        c.strokeStyle = "#fff"; c.lineWidth = 2; c.setLineDash([7, 5]); c.stroke(); c.setLineDash([]);
        c.font = `700 13px ${font}`;
        const text = live.current.guessLabel, tw = c.measureText(text).width + 16;
        const tx = Math.min(x1, width - bx - 8) - tw, ty = Math.max(-by + 6, Math.min(y - 26, height - by - 28));
        c.fillStyle = p.chip; c.beginPath(); c.roundRect(tx, ty, tw, 22, 11); c.fill();
        c.fillStyle = p.ink; c.textBaseline = "middle"; c.fillText(text, tx + 8, ty + 11.5);
        c.globalAlpha = 1;
      }
      c.restore();

      // Small country.
      const aw = mix(aM.width, aT.width, morph) * k, ah = mix(aM.height, aT.height, morph) * k;
      const aPath = tracePath(A.mercator, A.trueSize, morph, k);
      const bob = hinted ? 0 : Math.sin(now / 420) * 2.5;
      const up = lift * 12 + (reducedMotion ? 0 : bob);
      c.save(); c.translate(pos.x, pos.y);
      if (!revealAt && !reducedMotion) c.rotate(Math.max(-0.16, Math.min(0.16, vel.x / 5200)));
      c.save(); c.translate(0, 5 + lift * 10); c.globalAlpha = 0.3 - lift * 0.08; c.fillStyle = "#02131f"; c.fill(aPath, "evenodd"); c.restore();
      c.translate(0, -up);
      c.fillStyle = "#9a3412"; for (let i = 4; i > 0; i -= 1.5) { c.save(); c.translate(0, i); c.fill(aPath, "evenodd"); c.restore(); }
      c.globalAlpha = dragging ? 0.93 : 1;
      drawFlagShape(c, aPath, aw, ah);
      c.globalAlpha = 1;
      if (Math.max(aw, ah) < 34) { c.strokeStyle = "#ea580c"; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(0, 0, 23, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
      c.restore();

      // Copies in flight.
      if (pour >= 0 && !doneSent) {
        sticker ??= makeSticker();
        const sw = sticker.width / dpr, sh = sticker.height / dpr;
        for (let i = 0; i < copies; i++) {
          const u = (pour - i * gap) / FLIGHT_MS;
          if (u <= 0 || u >= 1) continue;
          const share = Math.min(1, (i + 0.5) / round.ratio);
          const ex = bx + Math.sin(i * 2.4) * bT.width * kTrue * 0.16, ey = by + levels(share) * kTrue;
          const e = u * u * (3 - 2 * u);
          c.save();
          c.globalAlpha = u > 0.8 ? (1 - u) / 0.2 : 1;
          c.translate(mix(pos.x, ex, e), mix(pos.y, ey, e) - Math.sin(u * Math.PI) * Math.min(90, height * 0.24));
          c.rotate(Math.sin(u * Math.PI) * (i % 2 ? 0.5 : -0.5));
          c.drawImage(sticker, -sw / 2, -sh / 2, sw, sh);
          c.restore();
        }
      }
      return { t, landed };
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || !width) return;
      const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (revealAt) {
        const t = now - revealAt;
        if (t > MORPH_MS) Object.assign(target, tray());
      }
      const stiffness = dragging ? 420 : 170, damping = dragging ? 30 : 17;
      for (const axis of ["x", "y"] as const) {
        vel[axis] += (stiffness * (target[axis] - pos[axis]) - damping * vel[axis]) * dt;
        pos[axis] += vel[axis] * dt;
      }
      lift += ((dragging ? 1 : 0) - lift) * Math.min(1, dt * 14);
      if (reducedMotion) { pos.x = target.x; pos.y = target.y; vel.x = vel.y = 0; lift = 0; }
      const { t, landed } = draw(now);
      if (revealAt) {
        if (!trueSent && t >= MORPH_MS * 0.55) { trueSent = true; live.current.onTrueSize(); }
        const shown = Math.floor(landed);
        if (shown !== sentCount && t > MORPH_MS + ZOOM_MS) { sentCount = shown; live.current.onCount(shown); }
        if (!doneSent && t > MORPH_MS + ZOOM_MS + pourMs + 300) { doneSent = true; live.current.onCount(round.ratio); live.current.onDone(); }
      }
      const settled = Math.hypot(vel.x, vel.y) < 2 && Math.hypot(target.x - pos.x, target.y - pos.y) < 0.4 && Math.abs(lift - (dragging ? 1 : 0)) < 0.01;
      const idleBob = !hinted && !reducedMotion;
      if (!settled || idleBob || (revealAt && !doneSent)) wake(); else last = 0;
    }
    function wake() { if (!frame && !disposed) frame = requestAnimationFrame(tick); }

    const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const keepIn = () => { target.x = Math.min(width - 14, Math.max(14, target.x)); target.y = Math.min(height - 14, Math.max(14, target.y)); };
    function down(e: PointerEvent) {
      if (revealAt || (e.pointerType === "mouse" && e.button !== 0)) return;
      const p = local(e);
      hinted = 1;
      if (hits(p)) {
        dragging = { id: e.pointerId, dx: target.x - p.x, dy: target.y - p.y };
        canvas.setPointerCapture(e.pointerId);
      }
      wake();
    }
    const hits = (p: { x: number; y: number }) => Math.abs(p.x - pos.x) <= Math.max(30, (aM.width * kMap) / 2 + 12) && Math.abs(p.y - pos.y) <= Math.max(30, (aM.height * kMap) / 2 + 12);
    /** Tapping free sea or land sends the shape there, for players who cannot drag. */
    function tap(e: MouseEvent) {
      const r = canvas.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (revealAt || hits(p)) return;
      hinted = 1; target.x = p.x; target.y = p.y; keepIn(); wake();
    }
    /** Only a touch on the shape blocks scrolling; the rest of the stage still pans the page. */
    function touch(e: TouchEvent) {
      const r = canvas.getBoundingClientRect(), f = e.touches[0];
      if (!revealAt && f && hits({ x: f.clientX - r.left, y: f.clientY - r.top })) e.preventDefault();
    }
    function move(e: PointerEvent) {
      if (!dragging || dragging.id !== e.pointerId) return;
      const p = local(e);
      target.x = p.x + dragging.dx; target.y = p.y + dragging.dy; keepIn(); wake();
    }
    function up(e: PointerEvent) { if (dragging?.id === e.pointerId) { dragging = null; wake(); } }

    api.current = {
      wake,
      nudge: (dx, dy) => { if (revealAt) return; hinted = 1; target.x += dx; target.y += dy; keepIn(); wake(); },
      reveal: () => { if (revealAt) return; dragging = null; hinted = 1; revealAt = performance.now() - (reducedMotion ? 60_000 : 0); if (reducedMotion) Object.assign(pos, tray()); wake(); },
      finish: () => { if (revealAt && !doneSent) { revealAt = performance.now() - 60_000; Object.assign(pos, tray()); wake(); } },
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const theme = new MutationObserver(wake);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("click", tap);
    canvas.addEventListener("touchstart", touch, { passive: false });
    resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect(); theme.disconnect(); flag.onload = null; api.current = null;
      canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("click", tap); canvas.removeEventListener("touchstart", touch);
    };
  }, [round, reducedMotion]);

  useEffect(() => { if (phase === "reveal") api.current?.reveal(); }, [phase]);
  useEffect(() => { if (skip) api.current?.finish(); }, [skip]);
  useEffect(() => { api.current?.wake(); }, [props.guess]);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={phase === "play" ? 0 : -1}
      role="img"
      aria-label={props.label}
      className="absolute inset-0 block h-full w-full cursor-grab touch-manipulation font-display outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary active:cursor-grabbing"
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 14;
        const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const delta = by[e.key];
        if (!delta) return;
        e.preventDefault();
        api.current?.nudge(...delta);
      }}
    />
  );
}

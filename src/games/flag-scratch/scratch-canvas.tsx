"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createSeededRandom } from "@/lib/random";
import { tweenAt } from "@/lib/utils";
import { SCRATCH_BRUSH_RADIUS, revealedFraction, type ScratchSpot } from "./generator";

/** One erase stroke in normalised coordinates (x, y of width/height; r in width units). A dot has equal ends. */
interface Stroke { x0: number; y0: number; x1: number; y1: number; r: number }

export interface ScratchCanvasHandle {
  revealSpot: (spot: ScratchSpot) => void;
  /** Exact uncovered share right now (not throttled). */
  measure: () => number;
}

const MASK_WIDTH = 120;
const KEY_STEP = 0.035;

let noiseTile: HTMLCanvasElement | null = null;
function noise(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 96;
  const ctx = tile.getContext("2d")!;
  const random = createSeededRandom("flag-scratch:foil-noise");
  for (let index = 0; index < 1400; index++) {
    const shade = random() < 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.05 + random() * 0.12})`;
    ctx.fillRect(Math.floor(random() * 96), Math.floor(random() * 96), 1 + Math.floor(random() * 2), 1);
  }
  noiseTile = tile;
  return tile;
}

function paintFoil(ctx: CanvasRenderingContext2D, width: number, height: number, dark: boolean, label: string) {
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, width, height);
  const base = ctx.createLinearGradient(0, 0, width, height);
  const stops = dark
    ? ["#3d434d", "#5b626e", "#30353d", "#565d69", "#2b3037"]
    : ["#c9ced6", "#eef0f3", "#b4bac4", "#e4e7ec", "#aab1bc"];
  stops.forEach((color, index) => base.addColorStop(index / (stops.length - 1), color));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  // Brushed-metal sheen: thin diagonal streaks.
  ctx.save();
  ctx.globalAlpha = dark ? 0.07 : 0.22;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1, width / 260);
  for (let offset = -height; offset < width; offset += Math.max(6, width / 42)) {
    ctx.beginPath();
    ctx.moveTo(offset, height);
    ctx.lineTo(offset + height, 0);
    ctx.stroke();
  }
  ctx.restore();
  const pattern = ctx.createPattern(noise(), "repeat");
  if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, width, height); }
  // Soft highlight band.
  const shine = ctx.createLinearGradient(0, 0, width, height * 0.6);
  shine.addColorStop(0.25, "rgba(255,255,255,0)");
  shine.addColorStop(0.45, dark ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.45)");
  shine.addColorStop(0.6, "rgba(255,255,255,0)");
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, width, height);
  // Label.
  const size = Math.max(12, Math.min(width / 14, height / 5));
  ctx.font = `700 ${size}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = dark ? "rgba(255,255,255,0.32)" : "rgba(30,41,59,0.38)";
  ctx.fillText(label, width / 2, height / 2, width * 0.86);
}

function eraseStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, width: number, height: number) {
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  const radius = stroke.r * width;
  if (stroke.x0 === stroke.x1 && stroke.y0 === stroke.y1) {
    ctx.beginPath();
    ctx.arc(stroke.x0 * width, stroke.y0 * height, radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = radius * 2;
  ctx.beginPath();
  ctx.moveTo(stroke.x0 * width, stroke.y0 * height);
  ctx.lineTo(stroke.x1 * width, stroke.y1 * height);
  ctx.stroke();
}

function isDark() {
  return document.documentElement.classList.contains("dark");
}

export const ScratchCanvas = forwardRef<ScratchCanvasHandle, {
  ratio: number;
  disabled: boolean;
  reducedMotion: boolean;
  label: string;
  ariaLabel: string;
  onCoverage: (fraction: number) => void;
  onReady: () => void;
}>(function ScratchCanvas({ ratio, disabled, reducedMotion, label, ariaLabel, onCoverage, onReady }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const sizeRef = useRef({ width: 0, height: 0 });
  const lastRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const latest = useRef({ onCoverage, label, onReady });
  useEffect(() => { latest.current = { onCoverage, label, onReady }; });

  const mainContext = () => canvasRef.current?.getContext("2d") ?? null;

  const measure = useCallback(() => {
    const mask = maskRef.current;
    const ctx = mask?.getContext("2d", { willReadFrequently: true });
    if (!mask || !ctx) return 0;
    return revealedFraction(ctx.getImageData(0, 0, mask.width, mask.height).data, mask.width, mask.height, 1);
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (timerRef.current !== null) return;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      latest.current.onCoverage(measure());
    }, 120);
  }, [measure]);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = mainContext();
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paintFoil(ctx, canvas.width, canvas.height, isDark(), latest.current.label);
    for (const stroke of strokesRef.current) eraseStroke(ctx, stroke, canvas.width, canvas.height);
  }, []);

  const addStroke = useCallback((stroke: Stroke, paintMain = true) => {
    strokesRef.current.push(stroke);
    const mask = maskRef.current;
    const maskCtx = mask?.getContext("2d", { willReadFrequently: true });
    if (mask && maskCtx) eraseStroke(maskCtx, stroke, mask.width, mask.height);
    const canvas = canvasRef.current;
    const ctx = mainContext();
    if (paintMain && canvas && ctx) eraseStroke(ctx, stroke, canvas.width, canvas.height);
    scheduleMeasure();
  }, [scheduleMeasure]);

  // Mask for coverage sampling, plus the visible layer sized to the device pixels.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mask = document.createElement("canvas");
    mask.width = MASK_WIDTH;
    mask.height = Math.max(1, Math.round(MASK_WIDTH / ratio));
    const maskCtx = mask.getContext("2d", { willReadFrequently: true })!;
    maskCtx.fillStyle = "#000";
    maskCtx.fillRect(0, 0, mask.width, mask.height);
    maskRef.current = mask;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      sizeRef.current = { width: rect.width, height: rect.height };
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      repaint();
    };
    resize();
    latest.current.onReady();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const themeObserver = new MutationObserver(repaint);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [ratio, repaint]);

  useImperativeHandle(ref, () => ({
    measure,
    revealSpot(spot) {
      const final: Stroke = { x0: spot.x, y0: spot.y, x1: spot.x, y1: spot.y, r: spot.r };
      if (reducedMotion) { addStroke(final); return; }
      addStroke(final, false);
      const started = performance.now();
      const grow = (now: number) => {
        const canvas = canvasRef.current;
        const ctx = mainContext();
        if (!canvas || !ctx) return;
        const progress = tweenAt(now, started, 260);
        const eased = 1 - (1 - progress) ** 3;
        eraseStroke(ctx, { ...final, r: Math.max(0.002, spot.r * eased) }, canvas.width, canvas.height);
        if (progress < 1) requestAnimationFrame(grow);
      };
      requestAnimationFrame(grow);
    },
  }), [addStroke, measure, reducedMotion]);

  function point(event: { clientX: number; clientY: number }) {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function brush() {
    // Keep the brush finger-sized on small screens.
    const width = sizeRef.current.width || 1;
    return Math.max(SCRATCH_BRUSH_RADIUS, 13 / width);
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const p = point(event);
    lastRef.current = { ...p, id: event.pointerId };
    setCursor(null);
    addStroke({ x0: p.x, y0: p.y, x1: p.x, y1: p.y, r: brush() });
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const last = lastRef.current;
    if (disabled || !last || last.id !== event.pointerId) return;
    event.preventDefault();
    const native = event.nativeEvent;
    const samples = typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
    let from = last;
    for (const sample of samples.length ? samples : [native]) {
      const p = point(sample);
      if (Math.abs(p.x - from.x) + Math.abs(p.y - from.y) < 0.002) continue;
      addStroke({ x0: from.x, y0: from.y, x1: p.x, y1: p.y, r: brush() });
      from = { ...p, id: event.pointerId };
    }
    lastRef.current = from;
  }

  function onPointerEnd(event: React.PointerEvent<HTMLCanvasElement>) {
    if (lastRef.current?.id !== event.pointerId) return;
    lastRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    if (disabled) return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const from = cursor ?? { x: 0.5, y: 0.5 };
    const to = {
      x: Math.min(1, Math.max(0, from.x + move[0] * KEY_STEP)),
      y: Math.min(1, Math.max(0, from.y + move[1] * KEY_STEP * ratio)),
    };
    addStroke({ x0: from.x, y0: from.y, x1: to.x, y1: to.y, r: brush() });
    setCursor(to);
  }

  return <>
    <canvas
      ref={canvasRef}
      tabIndex={disabled ? -1 : 0}
      role="img"
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onKeyDown={onKeyDown}
      onBlur={() => setCursor(null)}
      onContextMenu={(event) => event.preventDefault()}
      className="absolute inset-0 h-full w-full cursor-crosshair touch-none select-none rounded-[inherit] outline-none focus-visible:ring-4 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    />
    {cursor && !disabled && <span aria-hidden className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-primary/20 shadow"
      style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }} />}
  </>;
});

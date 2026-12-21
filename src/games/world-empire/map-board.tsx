"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from "react";
import { select as d3select } from "d3-selection";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Crosshair, Loader2, Maximize, Minus, Plus } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { loadCountries, type CountryFeature } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { SHIELD, SYMBOLS } from "./crest";
import { PLAYER, type Move, type Rival, type Target } from "./engine";
import type { MapId } from "./maps";
import { DOT_SIZE, buildScene, joinBoxes, liftOf, paintMap, paintWave, screenSize, type Scene, type View, type Wave } from "./map-scene";
import { buildPalette, type Palette } from "./palette";

export interface BoardHandle {
  /** Shows moves one after another; resolves when the board has caught up. */
  play: (moves: Move[]) => Promise<void>;
  focus: (codes: string[]) => void;
}
export interface BoardArrow { from: string | null; to: string; by: number }
interface Flight { move: Move; start: number; flight: number; settle: number; landed: boolean }

interface Props {
  ref?: Ref<BoardHandle>;
  mapId: MapId;
  owner: Record<string, number>;
  rivals: Rival[];
  home: string | null;
  targets: Target[];
  shields: string[];
  selected: string | null;
  label: string | null;
  arrow: BoardArrow | null;
  /** Hides the shapes while a question about them is open. */
  fogged: boolean;
  dark: boolean;
  reducedMotion: boolean;
  /** Countries framed when a map opens; empty frames the whole map. */
  front: string[];
  /** Minimap and view buttons, below the status bar. */
  controls: boolean;
  /** Panel that covers part of the board. */
  panelRef: RefObject<HTMLElement | null>;
  onPick: (cca3: string) => void;
}

const MIN_BADGE = 24;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const crestPaths = new Map<string, Path2D>();
function crestPath(d: string): Path2D {
  let path = crestPaths.get(d);
  if (!path) crestPaths.set(d, (path = new Path2D(d)));
  return path;
}

export function MapBoard(props: Props) {
  const { ref, mapId, owner, rivals, dark, fogged, panelRef } = props;
  const { t } = useT();
  const wrap = useRef<HTMLDivElement>(null);
  /** Takes gestures; stays put while the picture below it is shifted. */
  const surface = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const [features, setFeatures] = useState<CountryFeature[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const scene = useMemo<Scene | null>(() => (features ? buildScene(mapId, features) : null), [features, mapId]);

  const live = useRef(props);
  const sceneRef = useRef<Scene | null>(null);
  const shown = useRef<Record<string, number>>(owner);
  const palette = useRef<Palette | null>(null);
  const view = useRef<View>({ k: 1, x: 0, y: 0 });
  const size = useRef({ width: 0, height: 0, ratio: 1 });
  const zoomer = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const frame = useRef(0);
  const painted = useRef({ k: 0, x: 0, y: 0, at: 0, cost: 0 });
  const movedAt = useRef(0);
  const stale = useRef(true);
  const miniStale = useRef(true);
  const miniImage = useRef<HTMLCanvasElement | null>(null);
  const flights = useRef<Flight[]>([]);
  const waves = useRef<{ wave: Wave; start: number; duration: number }[]>([]);
  const camera = useRef<{ from: View; to: View; start: number; duration: number } | null>(null);
  const finished = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    loadCountries("50m").then((list) => { if (active) setFeatures(list); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  // ── Frame loop ──────────────────────────────────────────────────────
  const tick = useRef<(time: number) => void>(() => {});
  const request = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame((time) => { frame.current = 0; tick.current(time); });
  }, []);

  /** Room left beside or above the panel. */
  const openArea = useCallback(() => {
    const { width, height } = size.current;
    const box = wrap.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    const top = live.current.controls ? 84 : 10;
    if (!box || !panel || !panel.width) return { x: 12, y: top, w: width - 24, h: height - top - 12 };
    if (panel.left - box.left > width * 0.4) return { x: 16, y: top, w: panel.left - box.left - 32, h: height - top - 16 };
    return { x: 12, y: top, w: width - 24, h: Math.max(90, panel.top - box.top - top - 10) };
  }, [panelRef]);

  const frameView = useCallback((box: [number, number, number, number], maxK: number): View => {
    const area = openArea();
    const k = Math.min(maxK, area.w / Math.max(1, box[2] - box[0]), area.h / Math.max(1, box[3] - box[1]));
    return { k, x: area.x + area.w / 2 - (k * (box[0] + box[2])) / 2, y: area.y + area.h / 2 - (k * (box[1] + box[3])) / 2 };
  }, [openArea]);

  const setView = useCallback((next: View) => {
    if (!surface.current || !zoomer.current) return;
    d3select(surface.current).call(zoomer.current.transform, zoomIdentity.translate(next.x, next.y).scale(next.k));
  }, []);

  const moveTo = useCallback((next: View, instant = false) => {
    if (instant || live.current.reducedMotion || !size.current.width) { camera.current = null; setView(next); return; }
    camera.current = { from: { ...view.current }, to: next, start: performance.now(), duration: 520 };
    request();
  }, [request, setView]);

  const focus = useCallback((codes: string[], instant = false) => {
    const current = sceneRef.current;
    const known = codes.filter((code) => current?.boxes[code]);
    if (!current || !known.length) return;
    // Very large countries are framed around their marker so that small neighbours stay visible.
    const reach = (current.frame[2] - current.frame[0]) * 0.13;
    const box = joinBoxes(known.map((code) => {
      const [x, y] = current.anchors[code];
      const [x0, y0, x1, y1] = current.boxes[code];
      return [Math.max(x0, x - reach), Math.max(y0, y - reach), Math.min(x1, x + reach), Math.min(y1, y + reach)];
    }));
    const pad = Math.max(8, (box[2] - box[0] + box[3] - box[1]) * 0.07);
    moveTo(frameView([box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], current.id === "world" ? 14 : 5.5), instant);
  }, [frameView, moveTo]);

  const showAll = useCallback(() => { const current = sceneRef.current; if (current) moveTo(frameView(current.frame, 10)); }, [frameView, moveTo]);

  // Everything the frame loop reads; refreshed after each render.
  useEffect(() => {
    live.current = props;
    stale.current = true;
    request();
  });
  useEffect(() => {
    if (!finished.current) { shown.current = owner; miniStale.current = true; stale.current = true; request(); }
  }, [owner, request]);
  const rivalKey = rivals.map((rival) => rival.id).join();
  useEffect(() => {
    const ctx = base.current?.getContext("2d");
    if (ctx) palette.current = buildPalette(ctx, dark, live.current.rivals.map((rival) => rival.id));
    stale.current = miniStale.current = true;
    request();
  }, [dark, rivalKey, request]);

  useEffect(() => {
    tick.current = (time) => {
      const current = sceneRef.current;
      const ctx = base.current?.getContext("2d");
      const top = over.current?.getContext("2d");
      const colors = palette.current;
      const { width, height, ratio } = size.current;
      if (!current || !ctx || !top || !colors || !width) return;
      const now = live.current;

      if (camera.current) {
        const { from, to, start, duration } = camera.current;
        const p = Math.min(1, (time - start) / duration);
        const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
        // Zoom geometrically around the moving centre so the flight feels even.
        const k = from.k * (to.k / from.k) ** Math.max(0, e);
        const mix = Math.abs(to.k - from.k) < 1e-6 ? e : (k - from.k) / (to.k - from.k);
        const cx = width / 2, cy = height / 2;
        const a = [(cx - from.x) / from.k, (cy - from.y) / from.k];
        const b = [(cx - to.x) / to.k, (cy - to.y) / to.k];
        const s = Math.abs(to.k - from.k) < 1e-6 ? e : (mix * to.k) / k;
        setView({ k, x: cx - k * (a[0] + (b[0] - a[0]) * s), y: cy - k * (a[1] + (b[1] - a[1]) * s) });
        if (p >= 1) { camera.current = null; setView(to); }
      }

      // Moves in progress
      for (const item of flights.current) {
        if (item.landed || time < item.start + item.flight) continue;
        item.landed = true;
        const { move } = item;
        if (!move.success) continue;
        const target = current.anchors[move.to];
        const from = current.anchors[move.from];
        const box = current.boxes[move.to];
        const entry: [number, number] = [Math.min(box[2], Math.max(box[0], from[0])), Math.min(box[3], Math.max(box[1], from[1]))];
        const reach = Math.max(...[[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]], target].map(([x, y]) => Math.hypot(x - entry[0], y - entry[1])));
        waves.current.push({ wave: { code: move.to, by: move.by, from: entry, reach: reach * 1.05, progress: 0 }, start: time, duration: item.settle });
      }
      for (const item of waves.current) {
        const p = Math.min(1, (time - item.start) / item.duration);
        item.wave.progress = p;
        if (p >= 1) { stale.current = true; shown.current = { ...shown.current, [item.wave.code]: item.wave.by }; miniStale.current = true; }
      }
      waves.current = waves.current.filter((item) => item.wave.progress < 1);
      flights.current = flights.current.filter((item) => time < item.start + item.flight + item.settle);
      if (finished.current && !flights.current.length && !waves.current.length) {
        const done = finished.current;
        finished.current = null;
        done();
      }

      // While the view moves, the last picture is shifted and scaled; it is redrawn a few times a second and at rest.
      const old = painted.current;
      const { k, x, y } = view.current;
      // The gap to the following frame tells how long this device needs for a full picture.
      if (!old.cost) old.cost = Math.max(1, time - old.at);
      const moving = camera.current !== null || time - movedAt.current < 90;
      const shifted = k !== old.k || x !== old.x || y !== old.y;
      const scale = k / old.k;
      if (!stale.current && shifted && moving && time - old.at < Math.max(170, old.cost * 6) && scale > 0.6 && scale < 1.7) {
        base.current!.style.transform = `matrix(${scale}, 0, 0, ${scale}, ${x - scale * old.x}, ${y - scale * old.y})`;
        request();
      } else if (stale.current || shifted) {
        stale.current = false;
        painted.current = { k, x, y, at: time, cost: 0 };
        base.current!.style.transform = "";
        paintMap(ctx, current, ratio, {
          view: view.current, width, height, owner: shown.current, palette: colors, selected: now.selected,
          targets: new Set(now.targets.map((target) => target.cca3)),
        });
        paintMini();
      }
      paintOverlay(top, current, colors, time);
      const pulsing = !now.reducedMotion && !now.fogged && (now.arrow !== null || now.targets.length > 0);
      if (camera.current || flights.current.length || waves.current.length || pulsing) request();
    };

    function paintMini() {
      const canvas = mini.current;
      const current = sceneRef.current;
      const colors = palette.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx || !current || !colors) return;
      const [, , w, h] = current.frame;
      const s = Math.min(canvas.width / w, canvas.height / h);
      const ox = (canvas.width - w * s) / 2, oy = (canvas.height - h * s) / 2;
      if (miniStale.current || !miniImage.current) {
        miniStale.current = false;
        const image = (miniImage.current ??= document.createElement("canvas"));
        image.width = canvas.width;
        image.height = canvas.height;
        const m = image.getContext("2d")!;
        m.fillStyle = colors.sea[1];
        m.fillRect(0, 0, image.width, image.height);
        m.setTransform(s, 0, 0, s, ox, oy);
        for (const shape of current.shapes) {
          const by = shape.code ? shown.current[shape.code] : -1;
          m.fillStyle = by >= PLAYER ? colors.empires[by].fill : shape.code ? colors.land : colors.outside;
          m.fill(shape.lite);
        }
        m.setTransform(1, 0, 0, 1, 0, 0);
        for (const code of Object.keys(current.anchors)) {
          const by = shown.current[code];
          if (by < PLAYER || screenSize(current, code, s) > 4) continue;
          m.fillStyle = colors.empires[by].fill;
          m.fillRect(current.anchors[code][0] * s + ox - 2, current.anchors[code][1] * s + oy - 2, 4, 4);
        }
      }
      ctx.drawImage(miniImage.current!, 0, 0);
      const area = openArea();
      const { k, x, y } = view.current;
      ctx.strokeStyle = colors.select;
      ctx.lineWidth = 3;
      ctx.strokeRect(((area.x - x) / k) * s + ox, ((area.y - y) / k) * s + oy, (area.w / k) * s, (area.h / k) * s);
    }

    function paintOverlay(ctx: CanvasRenderingContext2D, current: Scene, colors: Palette, time: number) {
      const { width, height, ratio } = size.current;
      const { k, x, y } = view.current;
      const now = live.current;
      const still = now.reducedMotion;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (now.fogged) return;
      for (const item of waves.current) paintWave(ctx, current, ratio, view.current, colors, item.wave);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const lift = liftOf(k);
      const at = (code: string): [number, number] => {
        const by = shown.current[code];
        return [current.anchors[code][0] * k + x, current.anchors[code][1] * k + y - (by === PLAYER ? lift : by > 0 ? lift * 0.55 : 0)];
      };
      const taken: [number, number, number][] = [];
      const free = (px: number, py: number, r: number) => taken.every(([ox, oy, or]) => Math.hypot(px - ox, py - oy) > r + or);

      const crest = (px: number, py: number, id: keyof typeof SYMBOLS, by: number, scale: number) => {
        ctx.save();
        ctx.translate(px - 12 * scale, py - 12 * scale);
        ctx.scale(scale, scale);
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.translate(0, 1.6);
        ctx.fill(crestPath(SHIELD));
        ctx.translate(0, -1.6);
        ctx.fillStyle = colors.empires[by].side;
        ctx.fill(crestPath(SHIELD));
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = colors.crest;
        ctx.stroke(crestPath(SHIELD));
        ctx.fillStyle = colors.crest;
        ctx.fill(crestPath(SYMBOLS[id]));
        ctx.restore();
      };
      if (now.home) { const [px, py] = at(now.home); crest(px, py, "player", PLAYER, 1.25); taken.push([px, py, 15]); }
      now.rivals.forEach((rival, index) => {
        if (!rival.alive || shown.current[rival.home] !== index + 1) return;
        const [px, py] = at(rival.home);
        crest(px, py, rival.id, index + 1, 1.15);
        taken.push([px, py, 14]);
      });
      for (const code of now.shields) {
        if (code === now.home || shown.current[code] !== PLAYER) continue;
        const [px, py] = at(code);
        ctx.save();
        ctx.translate(px - 7, py - 7);
        ctx.scale(0.6, 0.6);
        ctx.fillStyle = colors.crest;
        ctx.fill(crestPath(SHIELD));
        ctx.strokeStyle = colors.empires[0].side;
        ctx.lineWidth = 2.5;
        ctx.stroke(crestPath(SHIELD));
        ctx.restore();
        taken.push([px, py, 8]);
      }

      // Attackable countries: strength in answers, or a small ring where space is tight.
      if (!flights.current.length && !now.arrow) {
        const order = [...now.targets].sort((a, b) => screenSize(current, b.cca3, k) - screenSize(current, a.cca3, k));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
        for (const target of order) {
          if (target.cca3 === now.selected) continue;
          const [px, py] = at(target.cca3);
          if (px < -20 || py < -20 || px > width + 20 || py > height + 20) continue;
          const wave = still ? 0 : (Math.sin(time / 420 + px * 0.01) + 1) / 2;
          if (screenSize(current, target.cca3, k) >= MIN_BADGE && free(px, py, 12)) {
            taken.push([px, py, 12]);
            ctx.globalAlpha = 0.5 * (1 - wave);
            ctx.strokeStyle = colors.select;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(px, py, 12 + wave * 7, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.fillStyle = colors.label;
            ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = target.fortified ? "#e2574c" : colors.select;
            ctx.setLineDash(target.fortified ? [4, 2.5] : []);
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = colors.labelText;
            ctx.fillText(String(target.need), px, py + 0.5);
          } else if (free(px, py, 4)) {
            taken.push([px, py, 4]);
            ctx.strokeStyle = colors.select;
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = 0.55 + 0.45 * wave;
            ctx.beginPath(); ctx.arc(px, py, 6.5 + wave * 2, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }

      if (now.arrow) {
        const { from, to, by } = now.arrow;
        if (from) ribbon(ctx, at(from), at(to), 1, colors.empires[by]?.edge ?? colors.select, colors.empires[by]?.side ?? colors.label, still ? null : time);
        const [px, py] = at(to);
        const wave = still ? 0.4 : (time / 900) % 1;
        ctx.strokeStyle = colors.empires[by]?.edge ?? colors.select;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 1 - wave;
        ctx.beginPath(); ctx.arc(px, py, 8 + wave * 20, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      for (const { move, start, flight, settle } of flights.current) {
        if (time < start) continue;
        const p = Math.min(1, (time - start) / flight);
        const after = Math.min(1, Math.max(0, (time - start - flight) / settle));
        const tone = colors.empires[move.by];
        ctx.globalAlpha = 1 - after;
        ribbon(ctx, at(move.from), at(move.to), easeOut(p) * (move.success ? 1 : 1 - after * 0.55), tone.edge, tone.side, null);
        if (after > 0 && !move.success) {
          // The challenge bounces off: a burst of short lines.
          const [px, py] = at(move.to);
          ctx.strokeStyle = colors.crest;
          ctx.lineWidth = 3;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.3;
            const r = 8 + easeOut(after) * 20;
            ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * r, py + Math.sin(a) * r); ctx.lineTo(px + Math.cos(a) * (r + 7), py + Math.sin(a) * (r + 7)); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (now.selected && now.label) {
        const [px, raw] = at(now.selected);
        const py = raw - Math.max(20, Math.min(34, screenSize(current, now.selected, k) * 0.35));
        ctx.font = "700 13px ui-sans-serif, system-ui, sans-serif";
        const half = ctx.measureText(now.label).width / 2 + 10;
        const cx = Math.max(half + 4, Math.min(width - half - 4, px));
        if (px < 0 || px > width || raw < 0 || raw > height) return;
        ctx.fillStyle = colors.label;
        ctx.beginPath(); ctx.roundRect(cx - half, py - 13, half * 2, 26, 9); ctx.fill();
        ctx.beginPath(); ctx.moveTo(px - 6, py + 12); ctx.lineTo(px + 6, py + 12); ctx.lineTo(px, py + 19); ctx.fill();
        ctx.fillStyle = colors.labelText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(now.label, cx, py + 0.5);
      }
    }
  }, [openArea, request, setView]);

  // ── Size, zoom and taps ─────────────────────────────────────────────
  useEffect(() => {
    sceneRef.current = scene;
    const canvas = surface.current;
    const element = wrap.current;
    if (!scene || !canvas || !element) return;
    miniStale.current = true;
    miniImage.current = null;
    let first = true;
    const zoomed = d3zoom<HTMLDivElement, unknown>()
      .clickDistance(6)
      .on("start", (event) => { if (event.sourceEvent) camera.current = null; })
      .on("zoom", (event) => {
        view.current = { k: event.transform.k, x: event.transform.x, y: event.transform.y };
        movedAt.current = performance.now();
        request();
      });
    zoomer.current = zoomed;
    d3select(canvas).call(zoomed).on("dblclick.zoom", null);
    const resize = () => {
      const { width, height } = element.getBoundingClientRect();
      if (!width || !height) return;
      const old = size.current;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      size.current = { width, height, ratio };
      for (const layer of [base.current, over.current]) if (layer) { layer.width = Math.round(width * ratio); layer.height = Math.round(height * ratio); }
      const fit = Math.min(width, height) / 1000;
      const [x0, y0, x1, y1] = scene.bounds;
      zoomed.scaleExtent([fit * 0.45, fit * 60]).extent([[0, 0], [width, height]])
        // Room to push edge countries out from under the panel.
        .translateExtent([[x0 - width / fit, y0 - height / fit], [x1 + width / fit, y1 + height / fit]]);
      if (first) {
        first = false;
        if (live.current.front.length) focus(live.current.front, true); else setView(frameView(scene.frame, 10));
      }
      else if (old.width) setView({ k: view.current.k, x: view.current.x + (width - old.width) / 2, y: view.current.y + (height - old.height) / 2 });
      stale.current = true;
      request();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => { observer.disconnect(); d3select(canvas).on(".zoom", null); };
  }, [scene, focus, frameView, request, setView]);
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; finished.current?.(); finished.current = null; }, []);

  function tap(event: React.MouseEvent) {
    const current = sceneRef.current;
    const ctx = over.current?.getContext("2d");
    const box = wrap.current?.getBoundingClientRect();
    if (!current || !ctx || !box) return;
    const px = event.clientX - box.left, py = event.clientY - box.top;
    const { k, x, y } = view.current;
    const distance = (code: string) => Math.hypot(current.anchors[code][0] * k + x - px, current.anchors[code][1] * k + y - py);
    const nearest = (codes: string[], limit: number) => codes.reduce<{ code: string | null; d: number }>((best, code) => { const d = distance(code); return d < best.d ? { code, d } : best; }, { code: null, d: limit }).code;
    const open = props.targets.map((target) => target.cca3);
    const small = (code: string) => screenSize(current, code, k) < DOT_SIZE * 1.6;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hit = current.shapes.find((shape) => shape.code && ctx.isPointInPath(shape.full, (px - x) / k, (py - y) / k))?.code;
    const code = nearest(open.filter(small), 20) ?? nearest(Object.keys(current.anchors).filter(small), 14) ?? hit ?? nearest(open, 28);
    request();
    if (code) props.onPick(code);
  }

  useImperativeHandle(ref, () => ({
    focus: (codes) => focus(codes),
    play: (moves) => {
      if (!moves.length) return Promise.resolve();
      if (live.current.reducedMotion || !sceneRef.current || document.hidden) {
        shown.current = { ...shown.current };
        for (const move of moves) if (move.success) shown.current[move.to] = move.by;
        stale.current = miniStale.current = true;
        request();
        return new Promise((resolve) => setTimeout(resolve, 350));
      }
      return new Promise((resolve) => {
        const mine = moves[0].by === PLAYER || moves.length === 1;
        const gap = mine ? 0 : Math.min(300, 1900 / moves.length);
        const now = performance.now();
        flights.current = moves.map((move, i) => ({ move, start: now + i * gap, flight: mine ? 380 : 420, settle: mine ? 720 : 560, landed: false }));
        // A hidden tab stops animation frames; never leave the game waiting for them.
        const timer = setTimeout(() => {
          flights.current = [];
          waves.current = [];
          for (const move of moves) if (move.success) shown.current = { ...shown.current, [move.to]: move.by };
          stale.current = miniStale.current = true;
          finished.current = null;
          resolve();
        }, moves.length * gap + 2400);
        finished.current = () => { clearTimeout(timer); resolve(); };
        request();
      });
    },
  }), [focus, request]);

  function zoomBy(factor: number) {
    const area = openArea();
    const { k, x, y } = view.current;
    const cx = area.x + area.w / 2, cy = area.y + area.h / 2;
    moveTo({ k: k * factor, x: cx - (cx - x) * factor, y: cy - (cy - y) * factor });
  }
  function jump(event: React.MouseEvent<HTMLCanvasElement>) {
    const current = sceneRef.current;
    const canvas = mini.current;
    if (!current || !canvas) return;
    const box = canvas.getBoundingClientRect();
    const [, , w, h] = current.frame;
    const s = Math.min(box.width / w, box.height / h);
    const mx = (event.clientX - box.left - (box.width - w * s) / 2) / s, my = (event.clientY - box.top - (box.height - h * s) / 2) / s;
    const area = openArea();
    const { k } = view.current;
    moveTo({ k, x: area.x + area.w / 2 - mx * k, y: area.y + area.h / 2 - my * k });
  }

  const wide = !scene || scene.frame[3] < 1050;
  const control = "flex h-11 w-11 items-center justify-center rounded-xl border border-border/70 bg-card/90 text-foreground shadow-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden bg-[#b9cdd0] dark:bg-[#070d18]">
      <div ref={surface} onClick={tap} className={cn("absolute inset-0 touch-none select-none overflow-hidden transition-[filter,opacity] duration-300 motion-reduce:transition-none", fogged && "opacity-60 blur-[18px]")}>
        <canvas ref={base} role="img" aria-label={t("worldempire.map.label")} className="absolute inset-0 h-full w-full origin-top-left" />
        <canvas ref={over} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>
      {props.controls && <div className={cn("absolute left-2 top-[5.25rem] z-10 flex flex-col gap-1.5 transition-opacity", fogged && "pointer-events-none opacity-0")} inert={fogged}>
        <canvas ref={mini} aria-hidden onClick={jump} width={wide ? 176 : 132} height={wide ? 104 : 176}
          className={cn("cursor-pointer rounded-lg border border-border/70 shadow-md", wide ? "h-[52px] w-[88px]" : "h-[88px] w-[66px]")} />
        <button type="button" className={control} aria-label={t("worldempire.map.front")} title={t("worldempire.map.front")} onClick={() => (props.front.length ? focus(props.front) : showAll())}><Crosshair className="h-5 w-5" aria-hidden /></button>
        <button type="button" className={control} aria-label={t("worldempire.map.all")} title={t("worldempire.map.all")} onClick={showAll}><Maximize className="h-5 w-5" aria-hidden /></button>
        <button type="button" className={cn(control, "max-lg:hidden")} aria-label={t("worldempire.map.in")} onClick={() => zoomBy(1.7)}><Plus className="h-5 w-5" aria-hidden /></button>
        <button type="button" className={cn(control, "max-lg:hidden")} aria-label={t("worldempire.map.out")} onClick={() => zoomBy(1 / 1.7)}><Minus className="h-5 w-5" aria-hidden /></button>
      </div>}
      {!scene && (
        <div className="absolute inset-x-0 top-[22%] z-10 flex flex-col items-center gap-3 px-6 text-center text-sm font-medium" role={failed ? "alert" : "status"}>
          {failed ? <>
            <p>{t("worldempire.map.failed")}</p>
            <button type="button" className={cn(control, "w-auto px-4 font-semibold")} onClick={() => { setFailed(false); setAttempt((n) => n + 1); }}>{t("worldempire.map.retry")}</button>
          </> : <><Loader2 className="h-6 w-6 animate-spin" aria-hidden />{t("worldempire.map.loading")}</>}
        </div>
      )}
    </div>
  );
}

/** Curved arrow that grows with `progress`; `time` lets light run along it. */
function ribbon(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], progress: number, color: string, outline: string, time: number | null) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < 6 || progress <= Math.min(0.35, 18 / length)) return;
  const bend = Math.min(70, length * 0.24) * (dx >= 0 ? -1 : 1);
  const mx = (from[0] + to[0]) / 2 - (dy / length) * bend, my = (from[1] + to[1]) / 2 + (dx / length) * bend;
  // Leaves the crest at the starting point readable.
  const origin = Math.min(0.35, 18 / length);
  const point = (t: number): [number, number] => [(1 - t) ** 2 * from[0] + 2 * (1 - t) * t * mx + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * my + t * t * to[1]];
  const direction = (t: number) => { const x = 2 * (1 - t) * (mx - from[0]) + 2 * t * (to[0] - mx), y = 2 * (1 - t) * (my - from[1]) + 2 * t * (to[1] - my); const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const head = Math.min(17, length * 0.4);
  const shaft = Math.max(origin + 0.01, progress - head / length);
  const scale = Math.min(1, length / 60);
  const left: [number, number][] = [], right: [number, number][] = [];
  for (let i = 0; i <= 18; i++) {
    const t = origin + ((shaft - origin) * i) / 18;
    const [x, y] = point(t);
    const [ux, uy] = direction(t);
    const half = (1.5 + 3.5 * (i / 18)) * scale;
    left.push([x - uy * half, y + ux * half]);
    right.unshift([x + uy * half, y - ux * half]);
  }
  const [bx, by] = point(shaft);
  const [ux, uy] = direction(shaft);
  const wing = 10.5 * scale;
  const outlinePoints = [...left, [bx - uy * wing, by + ux * wing], point(progress), [bx + uy * wing, by - ux * wing], ...right];
  ctx.beginPath();
  outlinePoints.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  if (time !== null) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    for (let i = 0; i < 3; i++) {
      const [x, y] = point(origin + ((time / 900 + i / 3) % 1) * (shaft - origin));
      ctx.beginPath(); ctx.arc(x, y, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
    }
  }
}

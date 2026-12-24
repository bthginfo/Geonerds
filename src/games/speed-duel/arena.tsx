"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { WIN_AT } from "./engine";

/**
 * The tug of war itself: two teams, a rope and a pool between them, drawn on
 * one canvas. It only shows what the engine decided; nothing here scores.
 */

export interface ArenaHandle {
  /** A correct answer: the team heaves, harder for faster answers (0…1). */
  tug: (side: "me" | "rival", power: number) => void;
  /** A wrong answer: the team loses its footing. */
  slip: (side: "me" | "rival") => void;
}

export type RivalLook = "human" | "bot" | "ghost";

interface ArenaProps {
  ref?: Ref<ArenaHandle>;
  /** Engine units, positive = the player is ahead. */
  position: number;
  finale: "me" | "rival" | "draw" | null;
  rival: RivalLook;
  reducedMotion: boolean;
  label: string;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: "dust" | "drop" | "confetti" }

const TEAM = 3;
const CONFETTI = ["#38bdf8", "#fbbf24", "#f472b6", "#34d399", "#a78bfa", "#ffffff"];

interface Scene { sky: [string, string, string]; far: string; mid: string; grass: [string, string]; soil: string; water: [string, string]; foam: string; night: boolean }
const DAY: Scene = { sky: ["#69c6f5", "#b9e7fb", "#fff3d6"], far: "#a9d9c5", mid: "#6fc18f", grass: ["#5fc264", "#2f8f4a"], soil: "#8a5a35", water: ["#38b6e8", "#0f6fae"], foam: "#e6fbff", night: false };
const NIGHT: Scene = { sky: ["#0a1030", "#1d2560", "#4b3a86"], far: "#262e63", mid: "#1c3f55", grass: ["#2f8a5c", "#14523c"], soil: "#3d2a24", water: ["#1f6fb4", "#0b2f63"], foam: "#bfe9ff", night: true };

const JERSEY = { me: ["#2f7bff", "#1b4fc4"], rival: ["#ff6a3d", "#c93a16"] } as const;

export function Arena({ ref, position, finale, rival, reducedMotion, label }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ position, finale, rival });
  const api = useRef<ArenaHandle & { wake: () => void }>({ tug: () => undefined, slip: () => undefined, wake: () => undefined });

  useEffect(() => { live.current = { position, finale, rival }; api.current.wake(); }, [position, finale, rival]);
  useImperativeHandle(ref, () => ({ tug: (side, power) => api.current.tug(side, power), slip: (side) => api.current.slip(side) }), []);

  useEffect(() => {
    const canvas = canvasRef.current, context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const c = context;
    let width = 0, height = 0, dpr = 1, frame = 0, last = 0, clock = 0, shake = 0, finaleAt = 0, disposed = false, travelled = 0;
    const rope = { x: 0, v: 0 };
    const effort = { me: 0, rival: 0 }, stumble = { me: 0, rival: 0 };
    let particles: Particle[] = [];
    let backdrop: HTMLCanvasElement | null = null, backdropNight: boolean | null = null;

    const u = () => Math.min(1.7, Math.max(0.86, Math.min(height / 190, width / 330)));
    const ground = () => height * 0.79;
    const poolHalf = () => 30 * u();
    const frontGap = () => poolHalf() + 32 * u();
    /** Rope travel at which the front puller is over the edge of the pool. */
    const reach = () => 40 * u();

    function spawn(kind: Particle["kind"], x: number, y: number, count: number, color?: string) {
      if (reducedMotion) return;
      for (let i = 0; i < count; i++) {
        const spread = Math.random() - 0.5;
        particles.push(kind === "dust"
          ? { kind, x: x + spread * 14, y, vx: spread * 60, vy: -20 - Math.random() * 40, life: 0, max: 0.5 + Math.random() * 0.3, size: 2 + Math.random() * 4, color: color ?? "rgba(255,244,214,.75)" }
          : kind === "drop"
            ? { kind, x: x + spread * 40, y, vx: spread * 190, vy: -130 - Math.random() * 190, life: 0, max: 1.1, size: 1.5 + Math.random() * 3, color: color ?? "#d9f6ff" }
            : { kind, x, y, vx: spread * 320, vy: -90 - Math.random() * 230, life: 0, max: 2.6 + Math.random(), size: 3 + Math.random() * 4, color: CONFETTI[Math.floor(Math.random() * CONFETTI.length)] });
      }
      if (particles.length > 260) particles = particles.slice(-260);
    }

    function paintBackdrop(s: Scene) {
      const off = document.createElement("canvas");
      off.width = width * dpr; off.height = height * dpr;
      const b = off.getContext("2d")!;
      b.scale(dpr, dpr);
      const g = ground();
      const sky = b.createLinearGradient(0, 0, 0, g);
      sky.addColorStop(0, s.sky[0]); sky.addColorStop(0.6, s.sky[1]); sky.addColorStop(1, s.sky[2]);
      b.fillStyle = sky; b.fillRect(0, 0, width, height);
      if (s.night) {
        for (let i = 0; i < 46; i++) { b.fillStyle = `rgba(255,255,255,${0.25 + ((i * 37) % 60) / 100})`; b.beginPath(); b.arc((i * 97.3) % width, ((i * 53.7) % (g * 0.62)), 0.6 + (i % 3) * 0.4, 0, 7); b.fill(); }
        // A crescent: the disc without the part a second disc covers.
        const mx = width * 0.82, my = g * 0.36;
        b.save(); b.beginPath(); b.rect(0, 0, width, g); b.moveTo(mx + 15, my - 3); b.arc(mx + 5, my - 3, 10, 0, 7); b.clip("evenodd");
        b.fillStyle = "#f6f1d5"; b.beginPath(); b.arc(mx, my, 11, 0, 7); b.fill(); b.restore();
      } else {
        const glow = b.createRadialGradient(width * 0.8, g * 0.4, 4, width * 0.8, g * 0.4, 70);
        glow.addColorStop(0, "rgba(255,250,220,1)"); glow.addColorStop(0.22, "rgba(255,236,170,.9)"); glow.addColorStop(1, "rgba(255,236,170,0)");
        b.fillStyle = glow; b.fillRect(0, 0, width, g);
        b.fillStyle = "rgba(255,255,255,.85)";
        for (const [x, y, r] of [[0.16, 0.42, 9], [0.52, 0.3, 7]] as const) { b.beginPath(); b.arc(width * x, g * y, r, 0, 7); b.arc(width * x + r * 1.2, g * y - r * 0.5, r * 1.25, 0, 7); b.arc(width * x + r * 2.6, g * y, r, 0, 7); b.fill(); }
      }
      const ridge = (base: number, amp: number, step: number, color: string, phase: number) => {
        b.fillStyle = color; b.beginPath(); b.moveTo(0, g);
        for (let x = 0; x <= width + step; x += 8) b.lineTo(x, g * base - Math.abs(Math.sin(x / step + phase)) * amp - Math.sin(x / (step * 0.37) + phase * 2) * amp * 0.18);
        b.lineTo(width, g); b.fill();
      };
      ridge(0.86, g * 0.34, 92, s.far, 0.6);
      ridge(0.96, g * 0.2, 61, s.mid, 2.1);
      // Bunting between two poles frames the pitch.
      b.strokeStyle = s.night ? "rgba(255,255,255,.35)" : "rgba(40,70,90,.35)"; b.lineWidth = 1.2; b.beginPath(); b.moveTo(0, g * 0.17); b.quadraticCurveTo(width / 2, g * 0.42, width, g * 0.17); b.stroke();
      const flags = Math.round(width / 26);
      for (let i = 1; i < flags; i++) {
        const t = i / flags, x = t * width, y = (1 - t) ** 2 * g * 0.17 + 2 * t * (1 - t) * g * 0.42 + t * t * g * 0.17;
        b.fillStyle = ["#2f7bff", "#ffd34d", "#ff6a3d", "#34c98a", "#ffffff"][i % 5];
        b.globalAlpha = 0.9; b.beginPath(); b.moveTo(x - 6, y); b.lineTo(x + 6, y); b.lineTo(x, y + 11); b.fill(); b.globalAlpha = 1;
      }
      const half = poolHalf(), mid = width / 2;
      // Pool.
      const water = b.createLinearGradient(0, g, 0, height);
      water.addColorStop(0, s.water[0]); water.addColorStop(1, s.water[1]);
      b.fillStyle = water; b.fillRect(mid - half - 6, g + 2, half * 2 + 12, height - g);
      // Banks.
      for (const dir of [-1, 1]) {
        b.save(); b.translate(mid, 0); b.scale(dir, 1);
        b.fillStyle = s.soil; b.beginPath(); b.moveTo(half, g); b.quadraticCurveTo(half - 3, height * 0.93, half + 9, height); b.lineTo(mid + 2, height); b.lineTo(mid + 2, g); b.fill();
        const grass = b.createLinearGradient(0, g, 0, g + 24); grass.addColorStop(0, s.grass[0]); grass.addColorStop(1, s.grass[1]);
        b.fillStyle = grass; b.beginPath(); b.moveTo(half - 3, g); b.lineTo(mid + 2, g); b.lineTo(mid + 2, g + 15);
        for (let x = mid; x > half; x -= 13) b.quadraticCurveTo(x - 6, g + 24, x - 13, g + 13);
        b.closePath(); b.fill();
        b.strokeStyle = "rgba(255,255,255,.35)"; b.lineWidth = 2; b.beginPath(); b.moveTo(half - 2, g + 1); b.lineTo(mid + 2, g + 1); b.stroke();
        // Edge line the losing team is dragged across.
        b.fillStyle = "#ffffff"; b.fillRect(half + 3, g, 4, 9);
        b.restore();
      }
      return off;
    }

    /** One puller. `dir` points towards the pool; everything leans the other way. */
    function puller(x: number, g: number, dir: number, side: "me" | "rival", index: number, k: number, fall: number, cheer: number) {
      const look = side === "rival" ? live.current.rival : "human";
      const strain = effort[side], slipped = stumble[side];
      const idle = reducedMotion ? 0 : Math.sin(clock * 3.4 + index * 1.3 + (side === "me" ? 0 : 2)) * 0.03;
      const lean = cheer ? 0.05 : 0.38 + strain * 0.42 + idle - slipped * 0.75;
      const stride = reducedMotion ? 0 : Math.sin(travelled / 5 + index * 2.1) * 4 * k;
      const jump = cheer && !reducedMotion ? Math.abs(Math.sin(clock * 7 + index)) * 9 * k : 0;
      c.save();
      c.translate(x, g - jump + slipped * 3 * k);
      c.scale(dir, 1);
      if (fall) { c.translate(fall * 16 * k, fall * 30 * k); c.rotate(fall * 1.5); }
      if (look === "ghost") c.globalAlpha = 0.72;
      const hip = { x: -5 * k - Math.sin(lean) * 9 * k, y: -15 * k + Math.max(0, lean - 0.4) * 7 * k };
      const chest = { x: hip.x - Math.sin(lean) * 17 * k, y: hip.y - Math.cos(lean) * 17 * k };
      const head = { x: chest.x - Math.sin(lean) * 11 * k + 1.5 * k, y: chest.y - Math.cos(lean) * 11 * k };
      const [light, dark] = look === "ghost" ? ["#c4b5fd", "#7c5fd3"] : JERSEY[side];
      c.lineCap = "round"; c.lineJoin = "round";
      // Shadow.
      if (!fall) { c.fillStyle = "rgba(0,0,0,.2)"; c.beginPath(); c.ellipse(-4 * k, 1.5 + jump, 15 * k, 3 * k, 0, 0, 7); c.fill(); }
      // Legs.
      const leg = (footX: number, kneeX: number, color: string) => { c.strokeStyle = color; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(hip.x, hip.y); c.lineTo(kneeX, -8 * k); c.lineTo(footX, -2 * k); c.stroke(); c.strokeStyle = look === "bot" ? "#33415c" : "#3a2a24"; c.lineWidth = 5 * k; c.beginPath(); c.moveTo(footX - 1 * k, -2 * k); c.lineTo(footX + 4 * k, -2 * k); c.stroke(); };
      const trousers = look === "bot" ? "#7f90ad" : look === "ghost" ? "#8f7ad1" : side === "me" ? "#1e3a72" : "#6b2413";
      leg(-9 * k - stride, -9 * k, trousers);
      leg(8 * k + strain * 4 * k + stride, 3 * k, trousers);
      // Torso.
      c.strokeStyle = dark; c.lineWidth = 14 * k; c.beginPath(); c.moveTo(hip.x, hip.y - 1 * k); c.lineTo(chest.x, chest.y); c.stroke();
      c.strokeStyle = light; c.lineWidth = 11 * k; c.beginPath(); c.moveTo(hip.x + 0.8 * k, hip.y - 1.5 * k); c.lineTo(chest.x + 0.8 * k, chest.y); c.stroke();
      // Arms.
      const ropeY = -22 * k;
      const arm = (hx: number, hy: number, color: string) => { c.strokeStyle = color; c.lineWidth = 4.6 * k; c.beginPath(); c.moveTo(chest.x + 1 * k, chest.y + 1.5 * k); c.lineTo(hx, hy); c.stroke(); c.fillStyle = look === "bot" ? "#dbe4f3" : "#ffd2ac"; c.beginPath(); c.arc(hx, hy, 3 * k, 0, 7); c.fill(); };
      if (cheer) { arm(chest.x + 11 * k, chest.y - 15 * k, light); arm(chest.x - 9 * k, chest.y - 16 * k, light); }
      else if (!fall) { arm(4 * k, ropeY, dark); arm(-1 * k, ropeY + 1 * k, light); }
      else { arm(chest.x + 14 * k, chest.y - 9 * k, light); arm(chest.x + 12 * k, chest.y + 6 * k, light); }
      // Head.
      c.translate(head.x, head.y);
      c.rotate(-lean * 0.35 * (cheer ? 0 : 1));
      const r = 9.5 * k;
      if (look === "bot") {
        c.fillStyle = "#dbe4f3"; c.strokeStyle = "#5b6b88"; c.lineWidth = 1.4 * k;
        c.beginPath(); c.roundRect(-r, -r * 0.92, r * 2, r * 1.84, 4 * k); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(0, -r); c.lineTo(0, -r - 5 * k); c.stroke();
        c.fillStyle = strain > 0.15 ? "#ff5c5c" : "#ffd34d"; c.beginPath(); c.arc(0, -r - 6 * k, 2.4 * k, 0, 7); c.fill();
        c.fillStyle = "#1c2740"; c.beginPath(); c.roundRect(-r * 0.6, -r * 0.5, r * 1.45, r * 0.95, 2.5 * k); c.fill();
        c.fillStyle = "#63e6ff"; c.fillRect(-1 * k, -r * 0.25, 2.6 * k, strain > 0.3 ? 1.6 * k : 3.6 * k); c.fillRect(4 * k, -r * 0.25, 2.6 * k, strain > 0.3 ? 1.6 * k : 3.6 * k);
      } else {
        // Globe heads: sea, two continents, a headband in team colour.
        const seaTone = look === "ghost" ? ["#efe9ff", "#a594e6"] : side === "me" ? ["#8fdcff", "#2b8fdd"] : ["#ffe0b0", "#f2963c"];
        const sphere = c.createRadialGradient(-r * 0.3, -r * 0.4, 1, 0, 0, r * 1.15);
        sphere.addColorStop(0, seaTone[0]); sphere.addColorStop(1, seaTone[1]);
        c.fillStyle = sphere; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
        c.save(); c.clip();
        c.fillStyle = look === "ghost" ? "#cabdf5" : side === "me" ? "#4fc26e" : "#d8602c";
        c.beginPath(); c.ellipse(-r * 0.62, -r * 0.1 + index * 1.2 * k, r * 0.5, r * 0.62, 0.4, 0, 7); c.fill();
        c.beginPath(); c.ellipse(r * 0.5, r * 0.75, r * 0.6, r * 0.32, -0.3, 0, 7); c.fill();
        c.fillStyle = light; c.fillRect(-r, -r * 0.74, r * 2, r * 0.36);
        c.restore();
        c.strokeStyle = "rgba(10,25,50,.45)"; c.lineWidth = 1 * k; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
        const happy = cheer > 0;
        c.strokeStyle = c.fillStyle = "#14213a"; c.lineWidth = 1.5 * k;
        for (const ex of [r * 0.12, r * 0.66]) {
          if (strain > 0.35 || happy) { c.beginPath(); c.arc(ex, happy ? 0.5 * k : -0.5 * k, 1.8 * k, happy ? Math.PI : 0.1, happy ? 0 : Math.PI - 0.1, false); c.stroke(); }
          else { c.beginPath(); c.arc(ex, -0.5 * k, 1.5 * k, 0, 7); c.fill(); }
        }
        c.beginPath();
        if (happy) { c.arc(r * 0.4, r * 0.3, 3 * k, 0, Math.PI); c.fill(); }
        else if (strain > 0.2 || slipped > 0.1) { c.fillStyle = "#fff"; c.fillRect(r * 0.12, r * 0.34, 5.4 * k, 2.6 * k); c.lineWidth = 0.9 * k; c.strokeRect(r * 0.12, r * 0.34, 5.4 * k, 2.6 * k); }
        else { c.moveTo(r * 0.18, r * 0.5); c.lineTo(r * 0.62, r * 0.46); c.stroke(); }
      }
      c.restore();
    }

    function draw() {
      const night = document.documentElement.classList.contains("dark");
      const s = night ? NIGHT : DAY;
      if (!backdrop || backdropNight !== night) { backdrop = paintBackdrop(s); backdropNight = night; }
      const k = u(), g = ground(), mid = width / 2;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(backdrop, 0, 0);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (shake > 0.05) c.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6);
      const half = poolHalf();
      // Water surface.
      c.strokeStyle = s.foam; c.lineWidth = 2; c.globalAlpha = 0.8; c.beginPath();
      for (let x = -half + 3; x <= half - 3; x += 4) { const y = g + 9 + Math.sin(x / 7 + clock * 3) * 1.4; if (x === -half + 3) c.moveTo(mid + x, y); else c.lineTo(mid + x, y); }
      c.stroke(); c.globalAlpha = 1;

      const shift = -rope.x * reach(); // Player on the left pulls the rope to the left.
      const end = live.current.finale;
      const since = finaleAt ? clock - finaleAt : 0;
      const loserFall = end && end !== "draw" ? Math.min(1, Math.max(0, since - 0.15) * 1.7) : 0;
      const ropeY = g - 22 * k;
      const gap = frontGap(), spacing = Math.min(35 * k, (mid - gap - 16 * k) / (TEAM - 1));
      const xOf = (side: "me" | "rival", index: number) => mid + (side === "me" ? -1 : 1) * (gap + index * spacing) + shift;

      // Rope.
      const x0 = xOf("me", TEAM - 1) - 24 * k, x1 = xOf("rival", TEAM - 1) + 24 * k;
      const slack = loserFall ? 16 * k * loserFall : 0;
      const vib = reducedMotion ? 0 : (effort.me + effort.rival) * 1.7 * Math.sin(clock * 46);
      const path = new Path2D(); path.moveTo(Math.max(-10, x0), ropeY + 6 * k); path.quadraticCurveTo(mid + shift, ropeY + vib + slack, Math.min(width + 10, x1), ropeY + 6 * k);
      c.lineCap = "round";
      c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 6 * k; c.save(); c.translate(0, 2.5); c.stroke(path); c.restore();
      c.strokeStyle = "#8a5a2b"; c.lineWidth = 5.6 * k; c.stroke(path);
      c.strokeStyle = "#e2b878"; c.lineWidth = 3.4 * k; c.setLineDash([5 * k, 3.4 * k]); c.lineDashOffset = -shift; c.stroke(path); c.setLineDash([]);
      // Marker ribbon on the middle of the rope.
      const rx = mid + shift, ry = ropeY + 3 * k + vib / 2 + slack / 2;
      c.fillStyle = "#e11d48"; c.beginPath(); c.moveTo(rx - 4 * k, ry); c.lineTo(rx + 4 * k, ry); c.lineTo(rx + (6 + Math.sin(clock * 5) * 2) * k, ry + 19 * k); c.lineTo(rx, ry + 14 * k); c.lineTo(rx - (5 - Math.sin(clock * 5) * 2) * k, ry + 19 * k); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(rx, ry, 4.2 * k, 0, 7); c.fill(); c.strokeStyle = "#9f1239"; c.lineWidth = 1.6 * k; c.stroke();

      for (const side of ["me", "rival"] as const) {
        const lost = end && end !== "draw" && end !== side, won = end === side;
        for (let i = TEAM - 1; i >= 0; i--) {
          const fall = lost ? Math.min(1, Math.max(0, loserFall * 1.5 - i * 0.35)) : 0;
          const drag = lost ? loserFall * (side === "me" ? 1 : -1) * (i + 0.6) * 15 * k : 0;
          puller(xOf(side, i) + drag, g, side === "me" ? 1 : -1, side, i, k, i === 0 ? fall : fall * 0.45, won && since > 0.4 ? 1 : 0);
        }
      }
      // Water in front of whoever fell in.
      if (loserFall) { c.save(); c.globalAlpha = 0.72; c.fillStyle = s.water[0]; c.fillRect(mid - half + 2, g + 11, half * 2 - 4, height - g); c.restore(); }

      for (const p of particles) {
        c.globalAlpha = Math.max(0, 1 - p.life / p.max);
        c.fillStyle = p.color;
        if (p.kind === "confetti") { c.save(); c.translate(p.x, p.y); c.rotate(p.life * 7 + p.size); c.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66); c.restore(); }
        else { c.beginPath(); c.arc(p.x, p.y, p.size * (p.kind === "dust" ? 1 + p.life * 2 : 1), 0, 7); c.fill(); }
      }
      c.globalAlpha = 1;
    }

    function tick(now: number) {
      frame = 0;
      if (disposed || !width) return;
      const dt = Math.min(0.034, last ? (now - last) / 1000 : 0.016);
      last = now; clock += dt;
      const { position: at, finale: end } = live.current;
      const goal = end === "me" ? 1.12 : end === "rival" ? -1.12 : Math.max(-1, Math.min(1, at / WIN_AT)) * 0.94;
      if (reducedMotion) rope.x = goal;
      else { rope.v += (60 * (goal - rope.x) - 9 * rope.v) * dt; const before = rope.x; rope.x += rope.v * dt; travelled += Math.abs(rope.x - before) * reach(); }
      for (const side of ["me", "rival"] as const) { effort[side] *= Math.exp(-dt * 1.9); stumble[side] *= Math.exp(-dt * 3); }
      shake *= Math.exp(-dt * 8);
      if (end && !finaleAt) {
        finaleAt = clock;
        if (end !== "draw") { shake = reducedMotion ? 0 : 7; spawn("drop", width / 2, ground() + 6, 46); }
      }
      if (!end) finaleAt = 0;
      if (end && end !== "rival" && clock - finaleAt < 0.9 && Math.random() < 0.55) spawn("confetti", width * (0.12 + Math.random() * (end === "draw" ? 0.76 : 0.36)), ground() - 30, 5);
      for (const p of particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === "dust" ? 40 : p.kind === "drop" ? 620 : 210) * dt; if (p.kind === "confetti") p.vx *= 0.985; }
      particles = particles.filter((p) => p.life < p.max);
      draw();
      if (!reducedMotion || (end && clock - finaleAt < 1)) wake();
    }
    function wake() { if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(tick); }
    function resize() {
      const rect = canvas!.getBoundingClientRect();
      const w = Math.round(rect.width), h = Math.round(rect.height);
      if (!w || !h || (w === width && h === height)) return;
      width = w; height = h; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas!.width = w * dpr; canvas!.height = h * dpr; backdrop = null; wake();
    }
    const edge = (side: "me" | "rival") => width / 2 + (side === "me" ? -1 : 1) * (frontGap() + 16 * u()) - rope.x * reach();
    api.current = {
      wake,
      tug: (side, power) => { effort[side] = Math.min(1, 0.55 + power * 0.45); shake = reducedMotion ? 0 : 1.5 + power * 2.5; for (let i = 0; i < TEAM; i++) spawn("dust", edge(side) + (side === "me" ? -1 : 1) * i * 30 * u(), ground(), 4); wake(); },
      slip: (side) => { stumble[side] = 1; spawn("dust", edge(side), ground(), 12); wake(); },
    };
    const observer = new ResizeObserver(resize); observer.observe(canvas);
    const theme = new MutationObserver(wake); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    const visible = () => { last = 0; wake(); };
    document.addEventListener("visibilitychange", visible);
    resize();
    return () => { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); theme.disconnect(); document.removeEventListener("visibilitychange", visible); };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} role="img" aria-label={label} className="block h-full w-full" />;
}

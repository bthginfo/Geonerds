/**
 * The meadow flowers and birch leaves of the wreath, drawn once into small
 * pictures. A flower is drawn in several stages between bud and full bloom, so
 * that it can open while the light passes over it.
 */

export type FlowerKind = "daisy" | "cornflower" | "buttercup" | "clover" | "cranesbill" | "bellflower";
export const FLOWER_KINDS: readonly FlowerKind[] = ["daisy", "cornflower", "buttercup", "clover", "cranesbill", "bellflower"];

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => 1 - (1 - t) ** 3;
/** Small fixed irregularities: no two petals are quite the same, but every drawing is. */
const wobble = (index: number, salt = 0) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
};

function petals(ctx: Ctx, count: number, turn: number, draw: (index: number) => void) {
  for (let index = 0; index < count; index++) {
    ctx.save();
    ctx.rotate(turn + (index * TAU) / count);
    draw(index);
    ctx.restore();
  }
}

function dots(ctx: Ctx, count: number, radius: number, size: number, color: string) {
  ctx.fillStyle = color;
  for (let index = 0; index < count; index++) {
    // Sunflower order: evenly spread without visible rows.
    const away = radius * Math.sqrt((index + 0.5) / count), angle = index * 2.399963;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * away, Math.sin(angle) * away, size, 0, TAU);
    ctx.fill();
  }
}

/** The green cup a bud sits in, seen from above. */
function sepals(ctx: Ctx, size: number, count = 5, color = "#5d9a45", dark = "#3f7a3a") {
  petals(ctx, count, 0.3, () => {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.quadraticCurveTo(size * 0.7, -size * 0.5, size, 0);
    ctx.quadraticCurveTo(size * 0.7, size * 0.5, 0, size * 0.42);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 0.025;
    ctx.stroke();
  });
}

/** A closed bud: petals still folded, their colour only at the tip. */
function bud(ctx: Ctx, color: string, tip: string) {
  sepals(ctx, 0.52);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.3, 0.3, 0, 0, TAU);
  ctx.fillStyle = "#6fae52";
  ctx.fill();
  petals(ctx, 5, 0.9, () => {
    ctx.beginPath();
    ctx.moveTo(0, -0.1);
    ctx.quadraticCurveTo(0.24, -0.12, 0.25, 0.02);
    ctx.quadraticCurveTo(0.16, 0.13, 0, 0.1);
    ctx.fillStyle = color;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(0, 0, 0.08, 0, TAU);
  ctx.fillStyle = tip;
  ctx.fill();
}

const PAINT: Record<FlowerKind, (ctx: Ctx, open: number) => void> = {
  daisy(ctx, open) {
    const long = mix(0.42, 0.98, ease(open)), wide = mix(0.05, 0.1, open);
    const ring = (count: number, turn: number, length: number, color: string, line: string) => petals(ctx, count, turn + (1 - open) * 0.7, (index) => {
      const far = length * (1 + wobble(index, count) * 0.05), half = wide * (1 + wobble(index, count + 3) * 0.12);
      ctx.beginPath();
      ctx.moveTo(0.1, -half * 0.55);
      ctx.bezierCurveTo(far * 0.45, -half * 1.35, far * 0.86, -half * 1.35, far * 0.98, -half * 0.35);
      // The little notch at the end of an oxeye daisy's petal.
      ctx.quadraticCurveTo(far * 0.955, 0, far, half * 0.35);
      ctx.bezierCurveTo(far * 0.86, half * 1.35, far * 0.45, half * 1.35, 0.1, half * 0.55);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0.3, 0);
      ctx.lineTo(far * 0.86, 0);
      ctx.strokeStyle = line;
      ctx.lineWidth = 0.014;
      ctx.stroke();
    });
    ring(13, 0.12, long * 0.97, "#dfe4ef", "#c3cbdf");
    ring(13, 0.36, long, "#ffffff", "#dfe5f0");
    const heart = mix(0.18, 0.29, open), glow = ctx.createRadialGradient(-heart * 0.35, -heart * 0.4, heart * 0.1, 0, 0, heart);
    glow.addColorStop(0, "#ffe36b");
    glow.addColorStop(0.65, "#ffc51f");
    glow.addColorStop(1, "#dd8a00");
    ctx.beginPath();
    ctx.arc(0, 0, heart, 0, TAU);
    ctx.fillStyle = glow;
    ctx.fill();
    dots(ctx, 26, heart * 0.84, 0.018, "#c97a00");
  },
  cornflower(ctx, open) {
    const long = mix(0.4, 0.98, ease(open));
    petals(ctx, 9, (1 - open) * 0.5, (index) => {
      const far = long * (1 + wobble(index, 5) * 0.07), half = far * mix(0.16, 0.3, open);
      ctx.beginPath();
      ctx.moveTo(0.06, -0.03);
      ctx.quadraticCurveTo(far * 0.5, -half * 0.35, far * 0.7, -half);
      ctx.lineTo(far * 0.83, -half * 0.55);
      ctx.lineTo(far * 0.96, -half * 0.62);
      ctx.lineTo(far * 0.9, -half * 0.16);
      ctx.lineTo(far * 1.04, 0);
      ctx.lineTo(far * 0.9, half * 0.16);
      ctx.lineTo(far * 0.96, half * 0.62);
      ctx.lineTo(far * 0.83, half * 0.55);
      ctx.lineTo(far * 0.7, half);
      ctx.quadraticCurveTo(far * 0.5, half * 0.35, 0.06, 0.03);
      ctx.fillStyle = index % 2 ? "#2f55e6" : "#4a71f7";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(far * 0.22, 0);
      ctx.lineTo(far * 0.9, 0);
      ctx.strokeStyle = "#9db4ff";
      ctx.lineWidth = 0.022;
      ctx.stroke();
    });
    petals(ctx, 13, 0.2, (index) => {
      const far = mix(0.22, 0.42, open) * (1 + wobble(index, 9) * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(far, 0);
      ctx.strokeStyle = index % 2 ? "#5a35b5" : "#7a4fd6";
      ctx.lineWidth = 0.06;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(far, 0, 0.03, 0, TAU);
      ctx.fillStyle = "#2a1f6b";
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(0, 0, 0.12, 0, TAU);
    ctx.fillStyle = "#3a2788";
    ctx.fill();
  },
  buttercup(ctx, open) {
    const long = mix(0.44, 0.94, ease(open)), half = mix(0.22, 0.5, open);
    petals(ctx, 5, 0.32 + (1 - open) * 0.5, (index) => {
      const far = long * (1 + wobble(index, 2) * 0.03);
      const sheen = ctx.createLinearGradient(0.1, 0, far, 0);
      sheen.addColorStop(0, "#f3a900");
      sheen.addColorStop(0.45, "#ffcf10");
      sheen.addColorStop(1, "#ffe44a");
      ctx.beginPath();
      ctx.moveTo(0.04, -0.06);
      ctx.bezierCurveTo(far * 0.35, -half * 1.05, far * 0.95, -half * 1.02, far, -half * 0.12);
      ctx.bezierCurveTo(far * 0.97, half * 1.02, far * 0.35, half * 1.05, 0.04, 0.06);
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.strokeStyle = "#dd9a00";
      ctx.lineWidth = 0.018;
      ctx.stroke();
      // Buttercups shine like lacquer: one bright patch on each petal.
      ctx.beginPath();
      ctx.ellipse(far * 0.68, -half * 0.3, far * 0.17, half * 0.2, -0.5, 0, TAU);
      ctx.fillStyle = "rgba(255,250,200,0.75)";
      ctx.fill();
    });
    petals(ctx, 14, 0, (index) => {
      ctx.beginPath();
      ctx.arc(mix(0.14, 0.25, open) + wobble(index) * 0.02, 0, 0.042, 0, TAU);
      ctx.fillStyle = index % 2 ? "#e79a00" : "#f8b90a";
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(0, 0, 0.14, 0, TAU);
    ctx.fillStyle = "#a9bf2c";
    ctx.fill();
    dots(ctx, 9, 0.12, 0.022, "#7f971c");
  },
  clover(ctx, open) {
    const size = mix(0.5, 0.94, ease(open));
    const ball = ctx.createRadialGradient(-size * 0.25, -size * 0.3, size * 0.1, 0, 0, size * 0.86);
    ball.addColorStop(0, "#ee8dbb");
    ball.addColorStop(1, "#a92f70");
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.8, 0, TAU);
    ctx.fillStyle = ball;
    ctx.fill();
    // From the outside in, so that the middle lies on top.
    for (let index = 58; index >= 0; index--) {
      const share = Math.sqrt((index + 0.5) / 59), away = share * size * 0.74, long = size * mix(0.2, 0.36, share), half = size * 0.115;
      ctx.save();
      ctx.rotate(index * 2.399963);
      ctx.translate(away, 0);
      ctx.beginPath();
      ctx.moveTo(-long * 0.5, 0);
      ctx.quadraticCurveTo(0, -half * 1.6, long * 0.62, 0);
      ctx.quadraticCurveTo(0, half * 1.6, -long * 0.5, 0);
      ctx.fillStyle = share > 0.82 ? (index % 2 ? "#c43f84" : "#d65495") : index % 3 === 0 ? "#fbbfdb" : index % 3 === 1 ? "#ef84b5" : "#e3659f";
      ctx.fill();
      ctx.restore();
    }
  },
  cranesbill(ctx, open) {
    const long = mix(0.42, 0.96, ease(open)), half = mix(0.18, 0.46, open);
    petals(ctx, 5, -0.31 + (1 - open) * 0.6, (index) => {
      const far = long * (1 + wobble(index, 4) * 0.03);
      const fade = ctx.createLinearGradient(0.05, 0, far, 0);
      fade.addColorStop(0, "#efe6ff");
      fade.addColorStop(0.38, "#b48cf0");
      fade.addColorStop(1, "#8a55d8");
      ctx.beginPath();
      ctx.moveTo(0.05, -0.05);
      ctx.bezierCurveTo(far * 0.4, -half * 1.1, far * 0.98, -half * 1.02, far * 0.98, -half * 0.18);
      ctx.quadraticCurveTo(far * 0.93, 0, far * 0.98, half * 0.18);
      ctx.bezierCurveTo(far * 0.98, half * 1.02, far * 0.4, half * 1.1, 0.05, 0.05);
      ctx.fillStyle = fade;
      ctx.fill();
      ctx.strokeStyle = "rgba(92,44,160,0.5)";
      ctx.lineWidth = 0.016;
      for (const side of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(0.18, side * 0.06);
        ctx.quadraticCurveTo(far * 0.5, side * half * 0.7, far * 0.84, side * half * 0.95);
        ctx.stroke();
      }
    });
    petals(ctx, 10, 0, () => {
      ctx.beginPath();
      ctx.moveTo(0.05, 0);
      ctx.lineTo(0.2, 0);
      ctx.strokeStyle = "#f7efff";
      ctx.lineWidth = 0.02;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0.22, 0, 0.032, 0, TAU);
      ctx.fillStyle = "#4b2a86";
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(0, 0, 0.07, 0, TAU);
    ctx.fillStyle = "#f3c3dd";
    ctx.fill();
  },
  /** Looking into the bell: a star of five points around a deep throat. */
  bellflower(ctx, open) {
    const long = mix(0.44, 1, ease(open)), waist = mix(0.3, 0.5, open), turn = -Math.PI / 2 + (1 - open) * 0.5;
    const shade = ctx.createRadialGradient(0, 0, 0.1, 0, 0, long);
    shade.addColorStop(0, "#5a6be0");
    shade.addColorStop(0.45, "#8fa3ff");
    shade.addColorStop(1, "#b9c7ff");
    ctx.beginPath();
    for (let index = 0; index < 5; index++) {
      const tip = turn + (index * TAU) / 5, before = tip - TAU / 10, after = tip + TAU / 10;
      if (index === 0) ctx.moveTo(Math.cos(before) * long * waist, Math.sin(before) * long * waist);
      ctx.bezierCurveTo(
        Math.cos(before + 0.12) * long * 0.86, Math.sin(before + 0.12) * long * 0.86,
        Math.cos(tip - 0.2) * long * 0.9, Math.sin(tip - 0.2) * long * 0.9, Math.cos(tip) * long, Math.sin(tip) * long,
      );
      ctx.bezierCurveTo(
        Math.cos(tip + 0.2) * long * 0.9, Math.sin(tip + 0.2) * long * 0.9,
        Math.cos(after - 0.12) * long * 0.86, Math.sin(after - 0.12) * long * 0.86, Math.cos(after) * long * waist, Math.sin(after) * long * waist,
      );
    }
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.strokeStyle = "rgba(70,82,190,0.7)";
    ctx.lineWidth = 0.022;
    ctx.stroke();
    ctx.lineWidth = 0.016;
    for (let index = 0; index < 5; index++) {
      const tip = turn + (index * TAU) / 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(tip) * long * 0.86, Math.sin(tip) * long * 0.86);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, mix(0.14, 0.2, open), 0, TAU);
    ctx.fillStyle = "#4453c4";
    ctx.fill();
    petals(ctx, 3, 0.4, () => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0.13, 0);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.055;
      ctx.stroke();
    });
  },
};

const BUDS: Record<FlowerKind, [string, string]> = {
  daisy: ["#f3f5fa", "#e8c7d3"], cornflower: ["#5b7cf5", "#2a3fb5"], buttercup: ["#f7cb1f", "#d79a00"],
  clover: ["#d9689f", "#b23c78"], cranesbill: ["#9d72e0", "#6a3fb4"], bellflower: ["#a5b4ff", "#5363d6"],
};

/** One flower in a circle of radius 1. `open` runs from 0 (bud) to 1. */
export function paintFlower(ctx: Ctx, kind: FlowerKind, open: number) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (open <= 0.02) bud(ctx, ...BUDS[kind]);
  else {
    if (open < 0.9) sepals(ctx, mix(0.52, 0.44, open));
    PAINT[kind](ctx, open);
  }
  ctx.restore();
}

export const LEAF_TONES = [
  { fill: "#4e9b3f", light: "#6fb955", vein: "#2f7436" },
  { fill: "#3d8a3b", light: "#5aa54a", vein: "#265f31" },
  { fill: "#6cb04a", light: "#93cc66", vein: "#3f7f38" },
  { fill: "#2f7a40", light: "#4a9a50", vein: "#1d5630" },
] as const;

/** A birch leaf from its stalk at 0 to its tip at 1: a rounded triangle with a sawn edge. */
export function paintLeaf(ctx: Ctx, tone: (typeof LEAF_TONES)[number]) {
  const teeth = 7;
  const edge = (side: 1 | -1) => {
    for (let index = 1; index <= teeth; index++) {
      const t = index / teeth, half = 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.98) ** 0.62);
      ctx.lineTo(0.1 + t * 0.9 - 0.045, side * (half + 0.028));
      ctx.lineTo(0.1 + t * 0.9, side * half * 0.97);
    }
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const side of [1, -1] as const) {
    ctx.beginPath();
    ctx.moveTo(0.06, 0);
    edge(side);
    ctx.lineTo(1.02, 0);
    ctx.closePath();
    // The half that faces the light is brighter: a leaf folded along its rib.
    ctx.fillStyle = side === 1 ? tone.fill : tone.light;
    ctx.fill();
  }
  ctx.strokeStyle = tone.vein;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.1, 0);
  ctx.lineTo(0.96, 0);
  ctx.stroke();
  ctx.lineWidth = 0.016;
  for (let index = 0; index < 4; index++) {
    const x = 0.22 + index * 0.17, reach = 0.25 - index * 0.045;
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 0.17, side * reach);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Cow parsley: a small white umbel that fills the gaps. */
export function paintUmbel(ctx: Ctx) {
  ctx.save();
  ctx.lineCap = "round";
  const heads = [[0.62, -0.62], [0.84, -0.3], [0.9, 0.04], [0.82, 0.36], [0.58, 0.64], [0.5, -0.3], [0.56, 0.06], [0.48, 0.36]] as const;
  ctx.strokeStyle = "#7fb35c";
  ctx.lineWidth = 0.045;
  for (const [x, y] of heads) {
    ctx.beginPath();
    ctx.moveTo(-0.8, 0);
    ctx.quadraticCurveTo(-0.1, y * 0.1, x, y);
    ctx.stroke();
  }
  heads.forEach(([x, y], index) => {
    for (let flower = 0; flower < 7; flower++) {
      const turn = flower * 1.05 + index, away = flower ? 0.13 : 0;
      ctx.beginPath();
      ctx.arc(x + Math.cos(turn) * away, y + Math.sin(turn) * away, 0.085, 0, TAU);
      ctx.fillStyle = flower % 2 ? "#ffffff" : "#eaf0e2";
      ctx.fill();
    }
  });
  ctx.restore();
}

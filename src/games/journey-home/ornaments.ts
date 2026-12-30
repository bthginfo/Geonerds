/** Patterns of the Chinese paper cut, drawn around a point with a radius, in the current style. */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function around(ctx: Ctx, x: number, y: number, r: number, turn: number, draw: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(r, r);
  draw();
  ctx.restore();
}
function dot(ctx: Ctx, x: number, y: number, r: number) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

/** Plum blossom: five petals held together by thin bridges of paper. Large ones get stamens. */
export function blossom(ctx: Ctx, x: number, y: number, r: number, turn = 0) {
  around(ctx, x, y, r, turn, () => {
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, -0.3);
      ctx.bezierCurveTo(-0.2, -0.36, -0.42, -0.5, -0.36, -0.76);
      ctx.bezierCurveTo(-0.3, -1.02, 0.3, -1.02, 0.36, -0.76);
      ctx.bezierCurveTo(0.42, -0.5, 0.2, -0.36, 0, -0.3);
      ctx.fill();
      ctx.restore();
    }
    dot(ctx, 0, 0, 0.13);
    if (r > 11) for (let i = 0; i < 5; i++) dot(ctx, Math.sin(((i + 0.5) / 5) * TAU) * 0.36, -Math.cos(((i + 0.5) / 5) * TAU) * 0.36, 0.055);
  });
}

/** A lucky cloud: two curls under a third one, with a trailing end. */
export function cloud(ctx: Ctx, x: number, y: number, r: number, flip = 1) {
  around(ctx, x, y, r, 0, () => {
    ctx.scale(flip, 1);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.135;
    ctx.beginPath();
    // Right curl and the base line with its trailing end.
    ctx.moveTo(-1, 0.52);
    ctx.bezierCurveTo(-0.5, 0.66, 0.3, 0.62, 0.62, 0.5);
    ctx.bezierCurveTo(1.02, 0.34, 1.02, -0.16, 0.66, -0.2);
    ctx.bezierCurveTo(0.32, -0.22, 0.26, 0.2, 0.52, 0.24);
    ctx.bezierCurveTo(0.66, 0.26, 0.72, 0.12, 0.64, 0.05);
    // Upper curl.
    ctx.moveTo(0.42, -0.3);
    ctx.bezierCurveTo(0.4, -0.78, -0.22, -0.86, -0.32, -0.44);
    ctx.bezierCurveTo(-0.38, -0.1, 0.06, -0.02, 0.12, -0.28);
    ctx.bezierCurveTo(0.14, -0.42, 0, -0.5, -0.07, -0.42);
    // Left curl.
    ctx.moveTo(-0.42, -0.2);
    ctx.bezierCurveTo(-0.86, -0.26, -1, 0.2, -0.66, 0.3);
    ctx.bezierCurveTo(-0.36, 0.36, -0.28, 0.04, -0.52, 0.03);
    ctx.stroke();
  });
}

/** Snow, for the winters of the north-east. */
export function snowflake(ctx: Ctx, x: number, y: number, r: number, turn = 0) {
  around(ctx, x, y, r, turn, () => {
    ctx.lineCap = "round";
    ctx.lineWidth = 0.13;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * TAU);
      ctx.beginPath();
      ctx.moveTo(0, -0.2); ctx.lineTo(0, -0.94);
      ctx.moveTo(-0.24, -0.8); ctx.lineTo(0, -0.56); ctx.lineTo(0.24, -0.8);
      ctx.stroke();
      ctx.restore();
    }
    dot(ctx, 0, 0, 0.1);
  });
}

/** Three peaks with snow, for the high west. */
export function peaks(ctx: Ctx, x: number, y: number, r: number) {
  around(ctx, x, y, r, 0, () => {
    const peak = (at: number, base: number, wide: number, high: number) => {
      ctx.beginPath();
      ctx.moveTo(at - wide, base);
      ctx.lineTo(at - wide * 0.36, base - high * 0.64);
      ctx.lineTo(at - wide * 0.16, base - high * 0.5);
      ctx.lineTo(at, base - high * 0.66);
      ctx.lineTo(at + wide * 0.16, base - high * 0.5);
      ctx.lineTo(at + wide * 0.36, base - high * 0.64);
      ctx.lineTo(at + wide, base);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(at - wide * 0.27, base - high * 0.74);
      ctx.lineTo(at, base - high);
      ctx.lineTo(at + wide * 0.27, base - high * 0.74);
      ctx.lineTo(at + wide * 0.15, base - high * 0.64);
      ctx.lineTo(at, base - high * 0.79);
      ctx.lineTo(at - wide * 0.15, base - high * 0.64);
      ctx.closePath();
      ctx.fill();
    };
    peak(-0.52, 0.5, 0.4, 0.78);
    peak(0.55, 0.5, 0.38, 0.7);
    peak(0.02, 0.5, 0.5, 1.2);
    ctx.lineCap = "round";
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.moveTo(-0.9, 0.68); ctx.lineTo(0.9, 0.68);
    ctx.stroke();
  });
}

/** Moon-shaped cut, the smallest and commonest of all. `turn` is the direction of its back. */
export function crescent(ctx: Ctx, x: number, y: number, r: number, turn: number) {
  around(ctx, x, y, r, turn, () => {
    ctx.beginPath();
    ctx.moveTo(-1, 0.18);
    ctx.quadraticCurveTo(0, -0.86, 1, 0.18);
    ctx.quadraticCurveTo(0, -0.24, -1, 0.18);
    ctx.fill();
  });
}

/** Waves as they are cut into the sea: rows of nested arches. */
export function waves(ctx: Ctx, width: number, height: number, size: number) {
  ctx.lineCap = "butt";
  for (let row = 0, y = 0; y < height + size; row++, y += size * 0.5) {
    for (let x = row % 2 ? size : 0; x < width + size; x += size * 2) {
      for (const r of [0.94, 0.62, 0.3]) { ctx.beginPath(); ctx.arc(x, y, size * r, Math.PI * 1.16, Math.PI * 1.84); ctx.stroke(); }
    }
  }
}

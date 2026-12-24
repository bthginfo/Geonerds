/** A memory game: among the turned cards lie the flag and the islands of Japan. */
export default async function cover(k) {
  const { view, look, tone, shape, accent } = k;
  k.ground(tone(0.45, 0.095));
  const w = 2.95, h = 3.95, gap = 0.42, table = k.group({ rot: [0, 0, -7] });
  const back = k.texture(738, 988, (ctx, tw, th) => {
    ctx.fillStyle = k.css(tone(0.66, 0.115)); ctx.fillRect(0, 0, tw, th);
    ctx.strokeStyle = k.css(tone(0.88, 0.06)); ctx.lineWidth = 9; ctx.strokeRect(46, 46, tw - 92, th - 92);
    ctx.translate(tw / 2, th / 2); ctx.fillStyle = k.css(tone(0.9, 0.055));
    ctx.beginPath(); ctx.arc(0, 0, 214, 0, 7); ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 176, 0, 7); ctx.lineWidth = 4; ctx.stroke();
    for (const [length, wide, from] of [[190, 36, 45], [285, 48, 0]]) for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
      ctx.save(); ctx.rotate(((from + i * 90) * Math.PI) / 180); ctx.fillStyle = k.css(side < 0 ? tone(0.93, 0.045) : tone(0.5, 0.11));
      ctx.beginPath(); ctx.moveTo(0, -length); ctx.lineTo(side * wide, -wide); ctx.lineTo(0, 0); ctx.fill(); ctx.restore();
    }
  });
  const card = (options) => k.slab(shape.rounded(w, h, 0.34), { h: 0.13, bevel: 0.03, round: 2, side: accent.paper, parent: table, ...options });
  for (let y = -1; y <= 1; y++) for (let x = -3; x <= 2; x++) {
    if (y === 0 && (x === -1 || x === 0)) continue;
    card({ map: back, at: [(x + 0.5) * (w + gap), y * (h + gap), 0], rot: [0, 0, k.random.range(-2.2, 2.2)] });
  }
  const left = k.group({ parent: table, at: [-(w + gap) / 2 - 0.42, 0.05, 1.15], rot: [5, 7, 5], size: 1.32 }), right = k.group({ parent: table, at: [(w + gap) / 2 + 0.42, 0.05, 1.35], rot: [5, -7, -6], size: 1.32 });
  card({ face: tone(0.9, 0.05, 185), parent: left }); card({ face: [0.985, 0.006, 90], parent: right });
  await k.flagCard("jp", { w: 2.35, r: 0.1, h: 0.07, at: [0, 0, 0.12], parent: left, side: tone(0.8, 0.02), rim: [0.86, 0.01, 200] });
  const earth = await k.world(50, 0.02), japan = earth.get("JPN");
  const map = k.chart(k.geo.geoConicEqualArea().parallels([32, 43]).rotate([-137, 0]), { fit: { type: "MultiPoint", coordinates: [[130, 31], [145.2, 45.3]] }, box: [2.35, 3.0], clip: null });
  const islands = map.shape(japan, 0.002).filter(({ outer }) => outer.every(([x, y]) => Math.abs(x) < w / 2 - 0.15 && Math.abs(y) < h / 2 - 0.15));
  k.slab(islands, { h: 0.1, bevel: 0.02, face: "#bc002d", at: [0, 0, 0.12], parent: right });
  view.tilt = 20; view.at = [0, 0, 0.4]; look.key.soft = 0.1;
}

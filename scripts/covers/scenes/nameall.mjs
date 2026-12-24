/** Africa filling up with colour, and a crown of flags for every country already named. */
export default async function cover(k) {
  const { view, look, tone, shape, random, accent } = k;
  k.scene.background = k.color(tone(0.76, 0.105));
  const R = 6.4, middle = [0, -5.75, 0], palette = [accent.coral, accent.sun, [0.78, 0.15, 150], [0.72, 0.16, 300], [0.8, 0.14, 55], accent.pink];
  const named = { DZA: 1, EGY: 4, SDN: 2, NGA: 2, GHA: 1, SEN: 5, ETH: 3, KEN: 0, TZA: 1, CMR: 4, MLI: 3, ZAF: 1, NAM: 2, AGO: 5, COD: 4, TCD: 5, CIV: 0, GIN: 2, UGA: 2, GAB: 3, MDG: 5, SOM: 4, Somaliland: 4, BWA: 0, ZMB: 3, MRT: 4, CAF: 0 };
  const africa = new Set((await k.countryList()).filter(({ continent, region }) => (continent ?? region) === "Africa" || (Array.isArray(continent) && continent.includes("Africa"))).map(({ cca3 }) => cca3));
  await k.globe({ r: R, rotate: [-17, 21, 0], whole: false, sea: tone(0.52, 0.12, 226), land: (code) => (code in named ? palette[named[code]] : africa.has(code) || code === "ESH" ? [0.985, 0.006, 90] : [0.78, 0.075, 205]), lift: (code) => (code in named ? 0.02 : 0.014), detail: 110, at: middle });
  const pole = k.paper([0.98, 0.006, 240]);
  const plant = async (code, angle, reach, z, seed) => {
    const a = (angle * Math.PI) / 180, holder = k.group({ at: [middle[0] + Math.sin(a) * R * 0.985, middle[1] + Math.cos(a) * R * 0.985, z], rot: [0, 0, -angle] });
    const post = k.rod(0.05, reach, pole, { parent: holder }); post.rotation.x = -Math.PI / 2;
    k.ball(0.12, accent.sun, { parent: holder, at: [0, reach, 0] });
    const place = { parent: holder, at: [1.17, reach - 0.86, 0.02] };
    if (code) await k.flagCloth(code, { height: 1.5, ratio: 1.5, fold: 0.13, waves: 1.0, phase: seed, sag: 0.04, px: 900, shine: 0.12, ...place });
    else k.slab(shape.rounded(2.2, 1.45, 0.06), { h: 0.04, bevel: 0.012, face: k.paper([0.985, 0.006, 230], { transparent: true, opacity: 0.55 }), ...place });
  };
  const back = [["gh", -57], ["za", -36], ["et", -15.5], [null, 5], ["ke", 25.5], ["cm", 46.5]], front = [["sn", -47], ["dz", -26], ["tz", -5.5], ["ng", 15], ["na", 36]];
  for (const [i, [code, angle]] of back.entries()) await plant(code, angle, 3.5 + random.range(-0.12, 0.12), -0.5, i * 1.7);
  for (const [i, [code, angle]] of front.entries()) await plant(code, angle, 1.95 + random.range(-0.1, 0.1), 0.75, i * 1.3 + 0.5);
  look.key.from = [-0.6, 0.6, 1.15]; look.key.soft = 0.08; look.reach = 10;
  view.at = [0.2, 0.15, 0]; view.fov = 24; view.zoom = 1;
}

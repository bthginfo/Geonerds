/** A wall of flags seen at an angle; one comes loose and flies towards you. */
export default async function cover(k) {
  const { view, look, tone } = k;
  k.ground(tone(0.3, 0.12));
  const wall = k.group({ rot: [0, 0, -13] });
  const rows = [
    ["hr", "pe", "lb", "mn", "be", "eg", "ro", "rs", "uy", "pa", "ec"],
    ["na", "fi", "in", "sc", "jm", "gr", "ma", "se", "cl", "ke", "al"],
    ["ni", "cz", "ug", "ch", "ar", "za", "lk", "ph", "vn", "no", "ge"],
    ["bo", "tz", "jp", "mx", "bb", "de", "bt", "cu", "ca", "gh", "si"],
    ["ie", "pt", "is", "co", "kr", "sn", "gb", "bd", "kz", "bw", "ee"],
    ["gy", "us", "pg", "it", "mk", "my", "tr", "ua", "et", "lr", "bg"],
    ["py", "sg", "fr", "dm", "dk", "nz", "at", "zm", "gd", "es", "lt"],
    ["hu", "tt", "mg", "pl", "cr", "la", "mu", "gm", "ve", "mz", "th"],
  ];
  const w = 2.52, h = 1.68, gap = 0.2;
  for (const [y, row] of rows.entries()) for (const [x, code] of row.entries()) {
    await k.flagCard(code, { ratio: 1.5, height: h, r: 0.13, h: 0.16, px: 480, parent: wall, at: [(x - 5) * (w + gap), (3.5 - y) * (h + gap), k.random.range(0, 0.16)] });
  }
  await k.flagCloth("br", { height: 4.7, fold: 0.62, waves: 1.75, phase: 2.2, sag: 0.16, hang: 0.7, px: 2000, at: [0.25, 0.05, 2.7], rot: [14, -6, 7] });
  view.tilt = 24; view.at = [0, -0.1, 0]; view.fov = 30;
  look.key.soft = 0.1;
}

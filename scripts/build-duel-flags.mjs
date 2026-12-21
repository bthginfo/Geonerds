// Small WebP copies of the flags for live Speed Duel questions. The server sends
// them inline, so neither a file name nor the SVG source names the country.
// Usage: node scripts/build-duel-flags.mjs
import { readdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const HEIGHT = 300, MAX_WIDTH = 560;
const out = {};
for (const file of readdirSync("public/flags-true").filter((f) => /^[a-z]{2}\.svg$/.test(f)).sort()) {
  const image = await sharp(`public/flags-true/${file}`, { density: 200, limitInputPixels: false })
    .resize({ height: HEIGHT, width: MAX_WIDTH, fit: "inside" }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toBuffer();
  out[file.slice(0, 2)] = image.toString("base64");
}
writeFileSync("src/data/duel-flags.json", `${JSON.stringify(out)}\n`);
const sizes = Object.values(out).map((s) => s.length);
console.log(sizes.length, "flags, total KB", Math.round(sizes.reduce((a, b) => a + b) / 1024), "largest KB", Math.round(Math.max(...sizes) / 1024));

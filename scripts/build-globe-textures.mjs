// Builds the five textures of the shared 3D globe (src/components/globe).
//
// Usage: node scripts/build-globe-textures.mjs <blue-marble.jpg> <black-marble.jpg> <ne_50m_lakes.geojson> <terrarium-z3-dir>
//
// Sources (all public domain):
// - NASA Blue Marble Next Generation w/ Topography and Bathymetry, July 2004 (Reto Stöckli, NASA Earth Observatory)
//   assets.science.nasa.gov/.../bmng-topography-bathymetry/july/world.topo.bathy.200407.3x5400x2700.jpg
// - NASA Black Marble 2016 (Joshua Stevens, NASA Earth Observatory; Miguel Román, NASA GSFC)
//   assets.science.nasa.gov/.../144000/144898/BlackMarble_2016_3km.jpg
// - Natural Earth 10m land (public/geo/countries-10m.json) and 50m lakes
// - Elevation: AWS Open Data Terrain Tiles, zoom 3 (NOAA ETOPO1 / USGS GMTED2010 at this zoom);
//   s3.amazonaws.com/elevation-tiles-prod/terrarium/3/{x}/{y}.png saved as <dir>/{x}-{y}.png
//
// Land colour and water colour are stored separately, each filled in smoothly under
// the other one. The shader joins them along the coast mask, so shores stay sharp
// when zoomed far beyond the resolution of the photographs.
import { readFileSync, mkdirSync, statSync } from "node:fs";
import sharp from "sharp";
import { geoArea, geoEquirectangular, geoPath } from "d3-geo";
import { feature } from "topojson-client";

const [day, night, lakesFile, terrainDir] = process.argv.slice(2);
if (!terrainDir) throw new Error("usage: build-globe-textures.mjs <blue-marble> <black-marble> <lakes.geojson> <terrain dir>");
const OUT = new URL("../public/geo/globe/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const W = 4096, H = 2048;

const world = JSON.parse(readFileSync(new URL("../public/geo/countries-10m.json", import.meta.url)));
// A few tiny Maldives atolls collapse to inverted slivers after quantisation; they would fill the whole globe.
const countries = feature(world, world.objects.countries).features
  .flatMap(({ geometry: g }) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates))
  .map((coordinates) => ({ type: "Polygon", coordinates }))
  .filter((polygon) => geoArea(polygon) < 2 * Math.PI);
const lakes = JSON.parse(readFileSync(lakesFile)).features.filter((f) => f.properties.scalerank <= 4);
const projection = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]).precision(0);
const path = geoPath(projection).digits(2);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><path fill="#fff" stroke="#fff" stroke-width=".12" d="${countries.map((f) => path(f) ?? "").join("")}"/>${lakes.map((f) => `<path fill="#000" d="${path(f) ?? ""}"/>`).join("")}</svg>`;
const maskSharp = sharp(Buffer.from(svg), { unlimited: true }).greyscale();
const mask = await maskSharp.clone().raw().toBuffer();
// A slight blur turns the hard edge into a ramp the shader can threshold cleanly.
await sharp(mask, { raw: { width: W, height: H, channels: 1 } }).blur(0.8).webp({ quality: 44, effort: 6 }).toFile(`${OUT}coast.webp`);

/** Pull-push fill: pixels with weight 0 take a smooth average of their surroundings. */
function fill(rgb, weight, w, h) {
  if (w <= 2 || h <= 2) return rgb;
  const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2);
  const small = new Float32Array(w2 * h2 * 3), sw = new Float32Array(w2 * h2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = (y >> 1) * w2 + (x >> 1);
    sw[j] += weight[i];
    for (let c = 0; c < 3; c++) small[j * 3 + c] += rgb[i * 3 + c] * weight[i];
  }
  for (let j = 0; j < sw.length; j++) if (sw[j] > 0) { for (let c = 0; c < 3; c++) small[j * 3 + c] /= sw[j]; sw[j] = Math.min(1, sw[j]); }
  const filled = fill(small, sw, w2, h2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (weight[i] >= 1) continue;
    const fx = Math.min(w2 - 1, Math.max(0, x / 2 - 0.25)), fy = Math.min(h2 - 1, Math.max(0, y / 2 - 0.25));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w2 - 1, x0 + 1), y1 = Math.min(h2 - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    for (let c = 0; c < 3; c++) {
      const v = (filled[(y0 * w2 + x0) * 3 + c] * (1 - tx) + filled[(y0 * w2 + x1) * 3 + c] * tx) * (1 - ty)
        + (filled[(y1 * w2 + x0) * 3 + c] * (1 - tx) + filled[(y1 * w2 + x1) * 3 + c] * tx) * ty;
      rgb[i * 3 + c] = rgb[i * 3 + c] * weight[i] + v * (1 - weight[i]);
    }
  }
  return rgb;
}

const photo = await sharp(day).resize(W, H, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
// Erode a little so mixed shore pixels never leak into either side.
const soft = await sharp(mask, { raw: { width: W, height: H, channels: 1 } }).blur(1.6).raw().toBuffer({ resolveWithObject: true });
const s = soft.data, sc = soft.info.channels;
const landWeight = new Float32Array(W * H), seaWeight = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  landWeight[i] = s[i * sc] > 225 ? 1 : 0;
  // Ice shelves and sea ice are white in the photo; only real blue counts as water.
  seaWeight[i] = s[i * sc] < 25 && photo[i * 3 + 2] > photo[i * 3] * 1.5 ? 1 : 0;
}

const toBytes = (a) => Buffer.from(Uint8ClampedArray.from(a));
const landRgb = fill(Float32Array.from(photo), landWeight, W, H);
await sharp(toBytes(landRgb), { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 48, effort: 6, smartSubsample: true }).toFile(`${OUT}land.webp`);

const seaRgb = fill(Float32Array.from(photo), seaWeight, W, H);
await sharp(toBytes(seaRgb), { raw: { width: W, height: H, channels: 3 } }).greyscale().resize(1024, 512).linear(2.6, -8).webp({ quality: 45, effort: 6 }).toFile(`${OUT}sea.webp`);

// City lights are warm, moonlit ice is blue: subtracting blue keeps only the lights.
const dark = await sharp(night).resize(2048, 1024, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
const glow = new Float32Array(2048 * 1024);
for (let i = 0; i < glow.length; i++) glow[i] = (dark[i * 3] * 1.5 - dark[i * 3 + 2] * 0.75 - 10) * 1.7;
await sharp(toBytes(glow), { raw: { width: 2048, height: 1024, channels: 1 } }).webp({ quality: 42, effort: 6 }).toFile(`${OUT}lights.webp`);

// Web Mercator elevation tiles → equirectangular, stored as the square root of the height for finer lowland steps.
const T = 2048, tiles = new Uint8Array(T * T * 3);
for (let tx = 0; tx < 8; tx++) for (let ty = 0; ty < 8; ty++) {
  const tile = await sharp(`${terrainDir}/${tx}-${ty}.png`).removeAlpha().raw().toBuffer();
  for (let y = 0; y < 256; y++) tiles.set(tile.subarray(y * 768, y * 768 + 768), ((ty * 256 + y) * T + tx * 256) * 3);
}
const heights = new Float32Array(T * 1024);
for (let y = 0; y < 1024; y++) {
  // Mercator tiles stop at 85 degrees, so the last rows repeat a safe latitude.
  const lat = Math.max(-81, Math.min(84, 90 - ((y + 0.5) / 1024) * 180)) * (Math.PI / 180);
  const my = Math.min(T - 1, Math.max(0, Math.round(((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * T - 0.5)));
  for (let x = 0; x < T; x++) {
    const o = (my * T + x) * 3, metres = tiles[o] * 256 + tiles[o + 1] + tiles[o + 2] / 256 - 32768;
    heights[y * T + x] = 255 * Math.sqrt(Math.max(0, metres) / 7000);
  }
}
await sharp(toBytes(heights), { raw: { width: T, height: 1024, channels: 1 } }).blur(0.6).webp({ quality: 50, effort: 6 }).toFile(`${OUT}relief.webp`);

let total = 0;
for (const f of ["coast", "land", "sea", "lights", "relief"]) { const { size } = statSync(`${OUT}${f}.webp`); total += size; console.log(f, Math.round(size / 1024), "KB"); }
console.log("total", Math.round(total / 1024), "KB");

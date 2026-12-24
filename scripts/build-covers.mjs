/**
 * Renders the cover picture of every game from code and saves
 * public/covers/<id>-960.webp and public/covers/<id>-480.webp.
 *
 *   node scripts/build-covers.mjs               all covers (about 40 s each)
 *   node scripts/build-covers.mjs flags pin     only these
 *   node scripts/build-covers.mjs --draft flags quick and rough, as PNG in --out <folder>
 *
 * Where a cover comes from, in this order:
 *   scripts/covers/scenes/<id>.mjs   a paper model: export default async (kit) => { ... }
 *   src/games/<id>/cover.ts          a drawing: export a function (ctx, width, height, assets?)
 *                                    named "default", "paint..." or "draw..."; it may be async
 *
 * Needs Playwright's Chromium. The same code always gives the same picture,
 * except for emoji, which come from the installed colour font (Noto).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCENES = path.join(ROOT, "scripts/covers/scenes"), TARGET = path.join(ROOT, "public/covers");
const ORIGIN = "http://covers.local";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const option = (name, fallback) => { const index = args.indexOf(`--${name}`); return index < 0 ? fallback : args.splice(index, 2)[1]; };
const flag = (name) => { const index = args.indexOf(`--${name}`); return index >= 0 && args.splice(index, 1).length > 0; };
const draft = flag("draft");
const out = option("out", TARGET), samples = Number(option("samples", draft ? 14 : 56)), scale = Number(option("scale", draft ? 1 : 2));

const drawn = readdirSync(path.join(ROOT, "src/games")).filter((id) => existsSync(path.join(ROOT, "src/games", id, "cover.ts")));
const modelled = existsSync(SCENES) ? readdirSync(SCENES).filter((name) => name.endsWith(".mjs")).map((name) => name.slice(0, -4)) : [];
const ids = args.length ? args : [...new Set([...modelled, ...drawn])];

const hues = Object.fromEntries([...readFileSync(path.join(ROOT, "src/games/look.ts"), "utf8").matchAll(/"?([\w-]+)"?: (\d+)/g)].map(([, id, hue]) => [id, Number(hue)]));

const TYPES = { ".mjs": "text/javascript", ".js": "text/javascript", ".ts": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg" };
const IMPORTS = {
  three: "/node_modules/three/build/three.module.js", "three/addons/": "/node_modules/three/examples/jsm/",
  "d3-geo": "/node_modules/d3-geo/src/index.js", "d3-array": "/node_modules/d3-array/src/index.js", internmap: "/node_modules/internmap/src/index.js",
  "topojson-client": "/node_modules/topojson-client/src/index.js", "@/": "/src/",
};

/** Hands the repository's files to the page; TypeScript loses its types on the way. */
async function serve(route) {
  const url = new URL(route.request().url());
  if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><script type="importmap">${JSON.stringify({ imports: IMPORTS })}</script><body>` });
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) return route.abort();
  // Site paths such as /geo/... live in public/.
  if (!existsSync(file)) file = [path.join(ROOT, "public", decodeURIComponent(url.pathname)), `${file}.ts`, `${file}.tsx`, path.join(file, "index.ts")].find((candidate) => existsSync(candidate)) ?? file;
  if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
  const extension = path.extname(file);
  if (extension === ".ts" || extension === ".tsx") {
    const ts = require("typescript");
    const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    return route.fulfill({ contentType: "text/javascript", body: code.replace(/(from\s+["'][^"']+\.json)(["'])/g, "$1?module$2") });
  }
  if (extension === ".json" && url.searchParams.has("module")) return route.fulfill({ contentType: "text/javascript", body: `export default ${readFileSync(file, "utf8")}` });
  return route.fulfill({ contentType: TYPES[extension] ?? "application/octet-stream", body: readFileSync(file) });
}

/** Runs in the page and returns the finished picture as PNG in base64. */
async function shoot({ id, hue, width, height, samples: count, model }) {
  const picture = document.createElement("canvas");
  picture.width = width; picture.height = height;
  const ctx = picture.getContext("2d");
  if (model) {
    const [{ createKit }, scene] = await Promise.all([import("/scripts/covers/kit/index.mjs"), import(`/scripts/covers/scenes/${id}.mjs`)]);
    const kit = await createKit({ id, hue, width, height, samples: count, shadow: count < 20 ? 1024 : 2048 });
    if (await scene.default(kit) !== "flat") ctx.drawImage(kit.studio.shoot(), 0, 0);
    if (kit.after) { ctx.save(); await kit.after(ctx, width, height); ctx.restore(); }
  } else {
    const drawing = await import(`/src/games/${id}/cover.ts`);
    const paint = drawing.default ?? Object.entries(drawing).find(([name, value]) => typeof value === "function" && /^(paint|draw)/.test(name))?.[1];
    if (!paint) throw new Error(`src/games/${id}/cover.ts exports nothing to paint with`);
    await paint(ctx, width, height, await drawing.loadAssets?.());
  }
  const bytes = new Uint8Array(await (await new Promise((done) => picture.toBlob(done, "image/png"))).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

/** The best quality that stays within the weight for this size. */
async function save(master, file, [width, height], heaviest) {
  const small = await sharp(master).resize(width, height, { kernel: "lanczos3" }).sharpen({ sigma: 0.6, m1: 0.35, m2: 0.8 }).png().toBuffer();
  for (let quality = 86; ; quality -= 4) {
    const data = await sharp(small).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (data.length <= heaviest || quality <= 50) { writeFileSync(file, data); return `${width}: ${(data.length / 1024).toFixed(0)} KB (q${quality})`; }
  }
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = 0;
for (const id of ids) {
  const page = await browser.newPage(), started = Date.now();
  page.on("console", (message) => { if (["error", "warning"].includes(message.type()) && !/GPU stall|GL Driver/.test(message.text())) console.log(`  [${id}] ${message.text().slice(0, 400)}`); });
  try {
    await page.route(`${ORIGIN}/**`, serve);
    await page.goto(`${ORIGIN}/`);
    const model = modelled.includes(id);
    if (!model && !drawn.includes(id)) throw new Error("no scene and no cover.ts");
    const master = Buffer.from(await page.evaluate(shoot, { id, hue: hues[id] ?? 258, width: 960 * scale, height: 600 * scale, samples, model }), "base64");
    if (draft) { writeFileSync(path.join(out, `${id}.png`), master); console.log(`${id} ${((Date.now() - started) / 1000).toFixed(1)} s`); }
    else {
      const weights = [await save(master, path.join(out, `${id}-960.webp`), [960, 600], 88 * 1024), await save(master, path.join(out, `${id}-480.webp`), [480, 300], 30 * 1024)];
      console.log(`${id} ${((Date.now() - started) / 1000).toFixed(1)} s, ${weights.join(", ")}`);
    }
  } catch (error) { failed++; console.error(`${id} failed: ${error.message.split("\n").slice(0, 6).join("\n")}`); }
  await page.close();
}
await browser.close();
process.exitCode = failed ? 1 : 0;

#!/usr/bin/env node
/**
 * Builds src/data/country-cities.json for "City Finder" from Natural Earth
 * 1:10m Populated Places (public domain, https://www.naturalearthdata.com/).
 *
 * Usage: node scripts/build-country-cities.mjs <ne_10m_populated_places.geojson>
 * Download: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/build-country-cities.mjs <ne_10m_populated_places.geojson>");
  process.exit(1);
}
const raw = readFileSync(source);
const countries = JSON.parse(readFileSync(new URL("../src/data/countries.json", import.meta.url), "utf8"));
const codes = new Set(countries.map((country) => country.cca3));
/** Natural Earth codes that differ from the app's cca3 codes. */
const REMAP = { PSX: "PSE", SOL: "SOM", CYN: "CYP", KOS: "UNK", SDS: "SSD" };
const MAX_PER_COUNTRY = 40;
const MIN_PER_COUNTRY = 4;

const byCountry = new Map();
for (const feature of JSON.parse(raw.toString("utf8")).features) {
  const p = feature.properties;
  const cca3 = REMAP[p.ADM0_A3] ?? p.ADM0_A3;
  if (!codes.has(cca3)) continue;
  const en = String(p.NAME_EN || p.NAME || "").trim();
  const de = String(p.NAME_DE || en).trim();
  const lat = Number(p.LATITUDE), lng = Number(p.LONGITUDE);
  if (!en || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  const list = byCountry.get(cca3) ?? [];
  list.push({ en, de, lat, lng, pop: Math.max(0, Math.round(Number(p.POP_MAX) || 0)), rank: Number(p.SCALERANK) || 10, capital: p.ADM0CAP === 1 || p.FEATURECLA === "Admin-0 capital", region: String(p.ADM1NAME || "").trim() });
  byCountry.set(cca3, list);
}

const out = {};
for (const [cca3, list] of [...byCountry].sort(([a], [b]) => a.localeCompare(b))) {
  // Cartographic importance first (capitals and major cities), then population.
  const seen = new Set();
  const cities = list
    .sort((a, b) => a.rank - b.rank || b.pop - a.pop || a.en.localeCompare(b.en))
    .filter((city) => { const key = city.en.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; })
    .slice(0, MAX_PER_COUNTRY)
    .map((city) => ({
      n: city.en,
      ...(city.de !== city.en ? { d: city.de } : {}),
      la: Math.round(city.lat * 1000) / 1000,
      lo: Math.round(city.lng * 1000) / 1000,
      p: city.pop,
      ...(city.capital ? { c: 1 } : {}),
      ...(city.region ? { r: city.region } : {}),
    }));
  if (cities.length >= MIN_PER_COUNTRY) out[cca3] = cities;
}

const file = new URL("../src/data/country-cities.json", import.meta.url);
writeFileSync(file, JSON.stringify({
  source: "Natural Earth 1:10m Populated Places v5 (public domain)",
  sourceSha256: createHash("sha256").update(raw).digest("hex"),
  countries: out,
}) + "\n");
console.log(`countries: ${Object.keys(out).length}, cities: ${Object.values(out).reduce((sum, list) => sum + list.length, 0)}`);

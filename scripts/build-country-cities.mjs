#!/usr/bin/env node
/**
 * Builds src/data/country-cities.json for "City Finder" from Natural Earth
 * 1:10m Populated Places (public domain, https://www.naturalearthdata.com/).
 *
 * Usage: node scripts/build-country-cities.mjs <ne_10m_populated_places.geojson>
 * Download: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson
 *
 * Besides ranking and trimming, the build checks every place against the
 * game's own 10m country geometry (public/geo/countries-10m.json):
 * - places that lie inside another country's outline on our map are left out,
 *   so a correct pin never lands outside the country drawn for the round;
 * - places in disputed areas listed in EXCLUDED_AREAS are left out entirely;
 * - far-flung overseas places (French overseas departments, Hawaii, the
 *   Azores, Canary and Galápagos Islands …) are left out when no chain of the
 *   country's places links them to its home landmass within LINK_KM. The map
 *   is fitted to the home landmass, so these would otherwise shrink the play
 *   area to a speck.
 * The national capital comes from src/data/countries.json, so the badge agrees
 * with every other GeoNerds game.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { feature } from "topojson-client";
import { geoArea, geoBounds, geoContains, geoDistance } from "d3-geo";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/build-country-cities.mjs <ne_10m_populated_places.geojson>");
  process.exit(1);
}
const raw = readFileSync(source);
const countries = JSON.parse(readFileSync(new URL("../src/data/countries.json", import.meta.url), "utf8"));
const topo = JSON.parse(readFileSync(new URL("../public/geo/countries-10m.json", import.meta.url), "utf8"));
const byCca3 = new Map(countries.map((country) => [country.cca3, country]));

/** Natural Earth codes that differ from the app's cca3 codes. */
const REMAP = { PSX: "PSE", SOL: "SOM", CYN: "CYP", KOS: "UNK", SDS: "SSD" };
/** Id-less map features that the app dissolves into a country (see src/lib/geo-companions.ts). */
const COMPANION_CCN3 = {
  "N. Cyprus": "196", "Cyprus U.N. Buffer Zone": "196", Dhekelia: "196", Akrotiri: "196",
  Somaliland: "706", "USNB Guantanamo Bay": "192", Baikonur: "398",
};
/**
 * Display-name fixes, keyed by country and Natural Earth NAME_EN: clearer
 * names where the short form misleads (Washington state vs D.C.), and German
 * names where Natural Earth offers a historic exonym few readers would know.
 */
const NAME_OVERRIDES = {
  "USA|Washington": { en: "Washington, D.C.", de: "Washington, D.C." },
  "DEU|Frankfurt": { en: "Frankfurt am Main", de: "Frankfurt am Main" },
  "BRA|Salvador": { de: "Salvador" },
  "CHN|Yizhou": { en: "Hami", de: "Hami" },
  "ROU|Târgu Jiu": { de: "Târgu Jiu" },
  "ROU|Zalău": { de: "Zalău" },
  "ROU|Târgu Mureș": { de: "Târgu Mureș" },
  "SRB|Novi Sad": { de: "Novi Sad" },
  "NPL|Jumla": { de: "Jumla" },
  "LBR|River Cess": { de: "River Cess" },
};
/** App capital spellings that Natural Earth writes differently. */
const CAPITAL_ALIASES = { MNG: "Ulaanbaatar" };
/**
 * Natural Earth files Crimean places under Russia (and the shared map draws
 * Crimea that way). A quiz should not assert either side of that dispute, so
 * places on the peninsula are left out of every country's pool.
 */
const EXCLUDED_AREAS = [{ name: "Crimea", south: 44.3, north: 46.25, west: 32.4, east: 36.7 }];
const SKIP_CLASSES = new Set(["Scientific station", "Meteorological Station", "Historic place"]);
const MAX_PER_COUNTRY = 40;
const MIN_PER_COUNTRY = 4;
/** Longest hop between two of a country's places that still counts as "connected". */
const LINK_KM = 800;
/** A place this close to a major landmass of its country seeds the home cluster. */
const SEED_KM = 50;
/** Tolerance for coastal/border points that fall just outside the 10m outline. */
const OWN_TOLERANCE_KM = 10;
const EARTH_KM = 6371;

/**
 * Natural Earth's NAME_EN comes from Wikidata and is occasionally another
 * entity altogether (Coquimbo → "Atlético Morelia", Colón → "Bucaramanga",
 * Oujda → "Taza"). Reviewed fixes, keyed by country and local NAME (plus
 * rounded coordinates where the local name itself is wrong).
 */
const LOCAL_NAME_FIXES = {
  "CHL|Coquimbo": { en: "Coquimbo" },
  "CHL|Vallenar": { en: "Vallenar" },
  "PAN|Colón": { en: "Colón" },
  "MAR|Oujda": { en: "Oujda" },
  "MEX|Mazatlán": { en: "Mazatlán" },
  "MEX|Tampico": { en: "Tampico" },
  "SAU|Hail": { en: "Ha'il" },
  "EGY|El Mansura": { en: "Mansoura" },
  "IRQ|Al Amarah": { en: "Amarah" },
  "SDN|Dongola": { en: "Dongola" },
  "KEN|Sotik": { en: "Sotik" },
  "COD|Mbanza-Ngungu": { en: "Mbanza-Ngungu" },
  "NER|Niamey|13.49|7.1": { en: "Maradi", de: "Maradi" },
};

function englishName(p, cca3) {
  const fix = LOCAL_NAME_FIXES[`${cca3}|${p.NAME}|${Math.round(p.LATITUDE * 100) / 100}|${Math.round(p.LONGITUDE * 10) / 10}`]
    ?? LOCAL_NAME_FIXES[`${cca3}|${p.NAME}`];
  const en = String(fix?.en || p.NAME_EN || p.NAME || "").trim();
  // "Jubail governorate", "Kilju County": the place, not the district.
  // A fix with a German name means the record's local names are wrong too.
  return { en: en.replace(/ (governorate|County)$/i, "").trim(), de: fix?.de, localNamesWrong: Boolean(fix?.de) };
}

function normalize(value) {
  return String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();
}

// ---- Geometry index -------------------------------------------------------
function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry];
  if (geometry.type === "MultiPolygon") return geometry.coordinates.map((coordinates) => ({ type: "Polygon", coordinates }));
  return [];
}
function prepare(polygon) {
  const [[west, south], [east, north]] = geoBounds(polygon);
  const ring = polygon.coordinates[0];
  const step = Math.max(1, Math.floor(ring.length / 4000));
  const sample = [];
  for (const r of polygon.coordinates) for (let i = 0; i < r.length; i += step) sample.push(r[i]);
  return { polygon, area: geoArea(polygon), west, south, east, north, sample };
}
const polygonsByOwner = new Map();
for (const f of feature(topo, topo.objects.countries).features) {
  const owner = f.id != null ? String(f.id) : COMPANION_CCN3[f.properties?.name] ?? `name:${f.properties?.name}`;
  const list = polygonsByOwner.get(owner) ?? [];
  for (const polygon of polygonsOf(f.geometry)) {
    // A few tiny 10m islets come out with reversed winding, i.e. "the whole
    // globe except this islet"; they would swallow every point.
    if (geoArea(polygon) > 2 * Math.PI) continue;
    list.push(prepare(polygon));
  }
  polygonsByOwner.set(owner, list);
}

function nearBounds(p, [lng, lat], km) {
  const dLat = (km / EARTH_KM) * (180 / Math.PI);
  const dLng = dLat / Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  if (lat < p.south - dLat || lat > p.north + dLat) return false;
  if (p.east - p.west >= 359) return true;
  const inLng = (x) => (p.west <= p.east ? x >= p.west - dLng && x <= p.east + dLng : x >= p.west - dLng || x <= p.east + dLng);
  return inLng(lng) || inLng(lng + 360) || inLng(lng - 360);
}
/** Great-circle km from a point to a polygon (0 inside), or Infinity beyond `limit`. */
function distanceKm(p, point, limit) {
  if (!nearBounds(p, point, limit)) return Infinity;
  if (geoContains(p.polygon, point)) return 0;
  let best = Infinity;
  for (const vertex of p.sample) best = Math.min(best, geoDistance(point, vertex) * EARTH_KM);
  return best <= limit ? best : Infinity;
}
function insideOther(ownCcn3, point) {
  for (const [owner, list] of polygonsByOwner) {
    if (owner === ownCcn3) continue;
    for (const p of list) if (nearBounds(p, point, 0) && geoContains(p.polygon, point)) return owner;
  }
  return null;
}

// ---- Places ---------------------------------------------------------------
const byCountry = new Map();
for (const feat of JSON.parse(raw.toString("utf8")).features) {
  const p = feat.properties;
  const cca3 = REMAP[p.ADM0_A3] ?? p.ADM0_A3;
  if (!byCca3.has(cca3) || SKIP_CLASSES.has(p.FEATURECLA)) continue;
  const override = NAME_OVERRIDES[`${cca3}|${String(p.NAME_EN || p.NAME || "").trim()}`] ?? {};
  const fixed = englishName(p, cca3);
  const en = String(override.en || fixed.en).trim();
  const de = String(override.de || fixed.de || p.NAME_DE || en).trim();
  const lat = Number(p.LATITUDE), lng = Number(p.LONGITUDE);
  if (!en || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  if (EXCLUDED_AREAS.some((a) => lat >= a.south && lat <= a.north && lng >= a.west && lng <= a.east)) continue;
  // SCALERANK 0 marks the world's largest cities; keep it (a falsy-default would demote Paris).
  const rank = Number.isFinite(Number(p.SCALERANK)) && p.SCALERANK !== null ? Number(p.SCALERANK) : 10;
  const names = (fixed.localNamesWrong ? [en, de] : [p.NAME, p.NAME_EN, p.NAMEASCII, p.LS_NAME, ...String(p.NAMEALT || "").split("|")])
    .map(normalize).filter(Boolean);
  const list = byCountry.get(cca3) ?? [];
  list.push({ en, de, lat, lng, names, pop: Math.max(0, Math.round(Number(p.POP_MAX) || 0)), rank, region: String(p.ADM1NAME || "").trim() });
  byCountry.set(cca3, list);
}

const out = {};
const report = [];
for (const [cca3, all] of [...byCountry].sort(([a], [b]) => a.localeCompare(b))) {
  const country = byCca3.get(cca3);
  const ccn3 = country.ccn3 ? String(country.ccn3).padStart(3, "0") : null;
  const own = ccn3 ? polygonsByOwner.get(ccn3) : undefined;
  if (!own?.length) { report.push(`${cca3}: no map geometry, skipped`); continue; }
  const capitalKey = normalize(CAPITAL_ALIASES[cca3] ?? country.capital);
  const largest = Math.max(...own.map((p) => p.area));
  const major = own.filter((p) => p.area >= largest * 0.25);
  // A namesake is another place with the same English and German name more
  // than 50 km away (closer ones are duplicate records of the same city).
  const hasNamesake = (city) => all.some((other) => other !== city
    && normalize(other.en) === normalize(city.en) && normalize(other.de) === normalize(city.de)
    && geoDistance([other.lng, other.lat], [city.lng, city.lat]) * EARTH_KM > 50);

  // 1. Drop places that our map draws inside another country.
  const placed = [];
  for (const city of all) {
    const point = [city.lng, city.lat];
    city.capital = Boolean(capitalKey) && city.names.includes(capitalKey);
    const ownKm = Math.min(...own.map((p) => distanceKm(p, point, OWN_TOLERANCE_KM)));
    if (ownKm > OWN_TOLERANCE_KM) {
      const other = insideOther(ccn3, point);
      if (other) { report.push(`${cca3}: dropped ${city.en} (inside ${other} on the map)`); continue; }
    }
    city.seed = city.capital || major.some((p) => distanceKm(p, point, SEED_KM) <= SEED_KM);
    placed.push(city);
  }

  // 2. Keep the home cluster: places linked to a major landmass (or the capital) by hops ≤ LINK_KM.
  const home = new Set(placed.filter((city) => city.seed));
  const queue = [...home];
  while (queue.length) {
    const from = queue.pop();
    for (const city of placed) {
      if (home.has(city)) continue;
      if (geoDistance([from.lng, from.lat], [city.lng, city.lat]) * EARTH_KM <= LINK_KM) { home.add(city); queue.push(city); }
    }
  }
  const remote = placed.filter((city) => !home.has(city));
  if (remote.length) report.push(`${cca3}: left out ${remote.length} remote: ${remote.sort((a, b) => a.rank - b.rank || b.pop - a.pop).slice(0, 8).map((c) => c.en).join(", ")}`);

  // 3. Capital first, then cartographic importance, then population.
  const seen = new Set();
  const cities = [...home]
    .sort((a, b) => Number(b.capital) - Number(a.capital) || a.rank - b.rank || b.pop - a.pop || a.en.localeCompare(b.en))
    .filter((city) => {
      const keys = [normalize(city.en), normalize(city.de)];
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    })
    .slice(0, MAX_PER_COUNTRY)
    .map((city) => ({
      n: city.en,
      ...(city.de !== city.en ? { d: city.de } : {}),
      la: Math.round(city.lat * 1000) / 1000,
      lo: Math.round(city.lng * 1000) / 1000,
      p: city.pop,
      ...(city.capital ? { c: 1 } : {}),
      ...(city.region ? { r: city.region } : {}),
      // Another place in this country shares the name: the prompt names the region.
      ...(!city.capital && city.region && normalize(city.region).replace(/ /g, "") !== normalize(city.en).replace(/ /g, "") && hasNamesake(city) ? { a: 1 } : {}),
    }));
  if (country.capital && !cities.some((city) => city.c)) report.push(`${cca3}: capital ${country.capital} not found`);
  if (cities.length >= MIN_PER_COUNTRY) out[cca3] = cities;
  else report.push(`${cca3}: only ${cities.length} places, skipped`);
}

const file = new URL("../src/data/country-cities.json", import.meta.url);
writeFileSync(file, JSON.stringify({
  source: "Natural Earth 1:10m Populated Places v5 (public domain)",
  sourceSha256: createHash("sha256").update(raw).digest("hex"),
  countries: out,
}) + "\n");
console.log(report.join("\n"));
console.log(`countries: ${Object.keys(out).length}, cities: ${Object.values(out).reduce((sum, list) => sum + list.length, 0)}`);

#!/usr/bin/env node
/**
 * Builds public/geo/regions/<cca3>.json for City Finder's "With regions" mode
 * from Natural Earth 1:10m Admin-1 states and provinces (public domain,
 * https://www.naturalearthdata.com/), one simplified TopoJSON per country
 * that has cities in src/data/country-cities.json, plus a manifest.
 *
 * Usage:
 *   npm install --no-save mapshaper@0.7.101   (or set MAPSHAPER_MODULE=/path/to/mapshaper.js)
 *   node scripts/build-city-regions.mjs <ne_10m_admin_1_states_provinces.geojson>
 * Download: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
 *
 * Rules (mirroring scripts/build-country-cities.mjs):
 * - Regions far from every listed city of the country (Hawaii, Alaska, the
 *   Canaries, Azores, Madeira, Galápagos, French overseas departments …) are
 *   dropped, like the cities themselves; the map is fitted to the home landmass.
 * - Crimea and Sevastopol are left out of every country, as the cities are.
 * - Reversed-winding islets ("the whole globe except this rock") are dropped.
 * - Countries whose admin-1 level is very fine (French départements, British
 *   districts, Italian provinces …) are dissolved into their familiar
 *   first-level regions, with reviewed English and German names.
 * Each region carries an id, an English name `n` and a German name `d` when
 * it differs. Simplification: Visvalingam (mapshaper), with a resolution
 * scaled to the country's size, and TopoJSON quantization.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { feature } from "topojson-client";
import { geoArea, geoDistance } from "d3-geo";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/build-city-regions.mjs <ne_10m_admin_1_states_provinces.geojson>");
  process.exit(1);
}
const mapshaper = (await import(process.env.MAPSHAPER_MODULE || "mapshaper").catch(() => {
  console.error("mapshaper is needed: npm install --no-save mapshaper@0.7.101, or set MAPSHAPER_MODULE.");
  process.exit(1);
})).default;

const raw = readFileSync(source);
const cityData = JSON.parse(readFileSync(new URL("../src/data/country-cities.json", import.meta.url), "utf8"));
const outDir = new URL("../public/geo/regions/", import.meta.url);

const REMAP = { PSX: "PSE", SOL: "SOM", CYN: "CYP", KOS: "UNK", SDS: "SSD" };
const EXCLUDED_AREAS = [{ name: "Crimea", south: 44.3, north: 46.25, west: 32.4, east: 36.7 }];
/** A region is part of the home map when some of its land lies this close to a listed city. */
const HOME_KM = 800;
const EARTH_KM = 6371;

/** Familiar first-level regions for countries whose admin-1 level is too fine to play. */
const DISSOLVE = {
  FRA: {
    key: (p) => p.region,
    names: {
      "Hauts-de-France": ["Hauts-de-France"], "Grand Est": ["Grand Est"],
      "Provence-Alpes-Côte-d'Azur": ["Provence-Alpes-Côte d'Azur"], "Auvergne-Rhône-Alpes": ["Auvergne-Rhône-Alpes"],
      "Nouvelle-Aquitaine": ["Nouvelle-Aquitaine"], Occitanie: ["Occitania", "Okzitanien"],
      "Bourgogne-Franche-Comté": ["Bourgogne-Franche-Comté"], "Pays de la Loire": ["Pays de la Loire"],
      Bretagne: ["Brittany", "Bretagne"], Normandie: ["Normandy", "Normandie"], Corse: ["Corsica", "Korsika"],
      "Centre-Val de Loire": ["Centre-Val de Loire"], "Île-de-France": ["Île-de-France"],
    },
  },
  ITA: {
    key: (p) => p.region,
    names: {
      "Valle d'Aosta": ["Aosta Valley", "Aostatal"], Piemonte: ["Piedmont", "Piemont"], Lombardia: ["Lombardy", "Lombardei"],
      "Trentino-Alto Adige": ["Trentino-South Tyrol", "Trentino-Südtirol"], Liguria: ["Liguria", "Ligurien"],
      "Emilia-Romagna": ["Emilia-Romagna"], Marche: ["Marche", "Marken"], Veneto: ["Veneto", "Venetien"],
      "Friuli-Venezia Giulia": ["Friuli-Venezia Giulia", "Friaul-Julisch Venetien"], Abruzzo: ["Abruzzo", "Abruzzen"],
      Molise: ["Molise"], Apulia: ["Apulia", "Apulien"], Basilicata: ["Basilicata", "Basilikata"],
      Calabria: ["Calabria", "Kalabrien"], Campania: ["Campania", "Kampanien"], Lazio: ["Lazio", "Latium"],
      Toscana: ["Tuscany", "Toskana"], Sicily: ["Sicily", "Sizilien"], Sardegna: ["Sardinia", "Sardinien"], Umbria: ["Umbria", "Umbrien"],
    },
  },
  ESP: {
    key: (p) => p.region,
    names: {
      Ceuta: ["Ceuta"], Melilla: ["Melilla"], "Foral de Navarra": ["Navarre", "Navarra"], "País Vasco": ["Basque Country", "Baskenland"],
      Aragón: ["Aragon", "Aragonien"], Cataluña: ["Catalonia", "Katalonien"], Extremadura: ["Extremadura"],
      Andalucía: ["Andalusia", "Andalusien"], Galicia: ["Galicia", "Galicien"], "Castilla y León": ["Castile and León", "Kastilien und León"],
      Valenciana: ["Valencian Community", "Valencia"], Murcia: ["Murcia"], Asturias: ["Asturias", "Asturien"],
      Cantabria: ["Cantabria", "Kantabrien"], "Canary Is.": ["Canary Islands", "Kanaren"], "Islas Baleares": ["Balearic Islands", "Balearen"],
      "La Rioja": ["La Rioja"], "Castilla-La Mancha": ["Castilla–La Mancha", "Kastilien-La Mancha"], Madrid: ["Madrid"],
    },
  },
  GBR: {
    key: (p) => (p.geonunit === "England" ? p.region : p.geonunit),
    names: {
      "Greater London": ["Greater London", "London"], "North West": ["North West England", "Nordwestengland"],
      "South East": ["South East England", "Südostengland"], "South West": ["South West England", "Südwestengland"],
      "Yorkshire and the Humber": ["Yorkshire and the Humber"], "West Midlands": ["West Midlands"],
      "North East": ["North East England", "Nordostengland"], East: ["East of England", "Ostengland"], "East Midlands": ["East Midlands"],
      Scotland: ["Scotland", "Schottland"], Wales: ["Wales"], "Northern Ireland": ["Northern Ireland", "Nordirland"],
    },
  },
  PHL: {
    key: (p) => p.region,
    names: {
      "Autonomous Region in Muslim Mindanao (ARMM)": ["Bangsamoro"], "Davao (Region XI)": ["Davao Region"],
      "Zamboanga Peninsula (Region IX)": ["Zamboanga Peninsula"], "MIMAROPA (Region IV-B)": ["Mimaropa"],
      "Dinagat Islands (Region XIII)": ["Caraga"], "Northern Mindanao (Region X)": ["Northern Mindanao", "Nord-Mindanao"],
      "SOCCSKSARGEN (Region XII)": ["Soccsksargen"], "Eastern Visayas (Region VIII)": ["Eastern Visayas", "Ost-Visayas"],
      "Central Luzon (Region III)": ["Central Luzon", "Zentral-Luzon"], "CALABARZON (Region IV-A)": ["Calabarzon"],
      "Bicol (Region V)": ["Bicol"], "National Capital Region": ["Metro Manila"], "Ilocos (Region I)": ["Ilocos"],
      "Cagayan Valley (Region II)": ["Cagayan Valley", "Cagayan-Tal"], "Central Visayas (Region VII)": ["Central Visayas", "Zentral-Visayas"],
      "Western Visayas (Region VI)": ["Western Visayas", "West-Visayas"], "Cordillera Administrative Region (CAR)": ["Cordillera"],
    },
  },
  UGA: {
    key: (p) => p.region,
    names: { Western: ["Western Region", "Westregion"], Central: ["Central Region", "Zentralregion"], Eastern: ["Eastern Region", "Ostregion"], Northern: ["Northern Region", "Nordregion"] },
  },
  LVA: {
    key: (p) => p.region,
    names: { Vidzeme: ["Vidzeme", "Livland"], Riga: ["Riga"], Latgale: ["Latgale", "Lettgallen"], Zemgale: ["Zemgale", "Semgallen"], Kurzeme: ["Courland", "Kurland"] },
  },
  AZE: {
    key: (p) => p.region,
    names: {},
  },
};

/** English names Natural Earth renders awkwardly, keyed by country and NE name. */
const REGION_NAME_FIXES = { "DEU|Bremen": ["Bremen"], "DEU|Hamburg": ["Hamburg"], "USA|District of Columbia": ["District of Columbia"] };
/**
 * Capital cities and the province around them often share one English name
 * in Natural Earth (Moscow / Moscow Oblast, Cork City / County Cork …).
 * Reviewed names by adm1_code; other clashes fall back to the local name,
 * and records that are truly the same unit are dissolved into one.
 */
const NAMES_BY_CODE = {
  "RUS-2365": ["Moscow", "Moskau"], "RUS-2364": ["Moscow Oblast", "Oblast Moskau"],
  "RUS-2400": ["Altai Republic", "Republik Altai"], "RUS-2399": ["Altai Krai", "Region Altai"],
  "UKR-4826": ["Kyiv", "Kiew"], "UKR-321": ["Kyiv Oblast", "Oblast Kiew"],
  "KAZ-4829": ["Almaty"], "KAZ-3207": ["Almaty Region", "Gebiet Almaty"],
  "BLR-4825": ["Minsk"], "BLR-2345": ["Minsk Region", "Minskaja Woblasz"],
  "BGR-2243": ["Sofia City", "Sofia-Stadt"], "BGR-2244": ["Sofia Province", "Oblast Sofia"],
  "HRV-1589": ["Zagreb"], "HRV-1588": ["Zagreb County", "Gespanschaft Zagreb"],
  "ARG-5493": ["Buenos Aires City", "Stadt Buenos Aires"], "ARG-1295": ["Buenos Aires Province", "Provinz Buenos Aires"],
  "PER-587": ["Lima Province", "Provinz Lima"], "PER-591": ["Lima Region", "Region Lima"],
  "TWN-1161": ["Hsinchu City", "Stadt Hsinchu"], "TWN-1162": ["Hsinchu County", "Landkreis Hsinchu"],
  "TWN-1171": ["Chiayi City", "Stadt Chiayi"], "TWN-1170": ["Chiayi County", "Landkreis Chiayi"],
  "IRL-5569": ["Cork City", "Stadt Cork"], "IRL-78": ["County Cork"],
  "IRL-5570": ["Limerick City", "Stadt Limerick"], "IRL-726": ["County Limerick"],
  "IRL-5568": ["Galway City", "Stadt Galway"], "IRL-713": ["County Galway"],
  "IRL-5571": ["Waterford City", "Stadt Waterford"], "IRL-1444": ["County Waterford"],
  "IRL-724": ["North Tipperary"], "IRL-5572": ["South Tipperary"],
  "YEM-3498": ["Sanaa City", "Stadt Sanaa"], "YEM-3496": ["Sanaa Governorate", "Gouvernement Sanaa"],
  "HUN-4909": ["Veszprém City", "Stadt Veszprém"], "HUN-3158": ["Veszprém County", "Komitat Veszprém"],
  "ARE-344": ["Neutral zone (Fujairah)", "Neutrale Zone (Fudschaira)"], "ARE-347": ["Neutral zone (Sayh Mudayrah)", "Neutrale Zone (Sayh Mudayrah)"],
};

const slug = (value) => String(value).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

function polygonsOf(geometry) {
  if (geometry?.type === "Polygon") return [geometry.coordinates];
  if (geometry?.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

/** Planar even-odd test, winding-independent, longitudes unwrapped around the point. */
function inPolygon([lng, lat], polygon) {
  let inside = false;
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = unwrap(ring[i][0], lng), yi = ring[i][1];
      const xj = unwrap(ring[j][0], lng), yj = ring[j][1];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
function unwrap(x, around) {
  let value = x;
  while (value - around > 180) value -= 360;
  while (value - around < -180) value += 360;
  return value;
}

/** Nearest km from any (sampled) vertex of the polygon to any of the points. */
function nearestKm(polygon, points) {
  const ring = polygon[0];
  const step = Math.max(1, Math.floor(ring.length / 400));
  let best = Infinity;
  for (let i = 0; i < ring.length; i += step) {
    for (const point of points) best = Math.min(best, geoDistance(ring[i], point) * EARTH_KM);
  }
  for (const point of points) if (inPolygon(point, polygon)) return 0;
  return best;
}

const byCountry = new Map();
for (const f of JSON.parse(raw.toString("utf8")).features) {
  const p = f.properties;
  const cca3 = REMAP[p.adm0_a3] ?? p.adm0_a3;
  if (!cityData.countries[cca3]) continue;
  if (EXCLUDED_AREAS.some((a) => p.latitude >= a.south && p.latitude <= a.north && p.longitude >= a.west && p.longitude <= a.east)) continue;
  const list = byCountry.get(cca3) ?? [];
  list.push(f);
  byCountry.set(cca3, list);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const manifest = {
  source: "Natural Earth 1:10m Admin-1 States, Provinces v5 (public domain)",
  sourceSha256: createHash("sha256").update(raw).digest("hex"),
  simplification: "mapshaper Visvalingam, interval ≈ country span / 1500, TopoJSON quantization 40000",
  countries: {},
};
const report = [];
let totalBytes = 0;

for (const [cca3, cities] of Object.entries(cityData.countries).sort(([a], [b]) => a.localeCompare(b))) {
  const features = byCountry.get(cca3) ?? [];
  const home = cities.map((city) => [city.lo, city.la]);
  const rule = DISSOLVE[cca3];
  const kept = [];
  const dropped = new Set();
  const count = (values) => values.reduce((map, v) => map.set(v, (map.get(v) ?? 0) + 1), new Map());
  const enCount = count(features.map((f) => f.properties.name_en || f.properties.name));
  const deCount = count(features.map((f) => f.properties.name_de || ""));
  const localCount = count(features.map((f) => f.properties.name));
  for (const f of features) {
    const p = f.properties;
    // Reversed-winding islets and parts far from every city of the country.
    const polygons = polygonsOf(f.geometry)
      .filter((polygon) => !(polygon[0].length <= 16 && geoArea({ type: "Polygon", coordinates: polygon }) > 2 * Math.PI));
    if (!polygons.length || !polygons.some((polygon) => nearestKm(polygon, home) <= HOME_KM)) { dropped.add(p.name); continue; }
    const groupKey = rule ? rule.key(p) || p.name : null;
    const neEn = p.name_en || p.name;
    const clash = enCount.get(neEn) > 1;
    const [en, de] = rule
      ? rule.names[groupKey] ?? [String(groupKey).replace(/ Economic Region$/, "")]
      : NAMES_BY_CODE[p.adm1_code]
        ?? [REGION_NAME_FIXES[`${cca3}|${p.name}`]?.[0] ?? (clash ? p.name : neEn), deCount.get(p.name_de) > 1 && localCount.get(p.name) < 2 ? undefined : p.name_de];
    // Repeated records of one unit (same local and English name) become one region.
    const sameUnit = !rule && !NAMES_BY_CODE[p.adm1_code] && clash && localCount.get(p.name) > 1;
    const key = rule ? `${cca3.toLowerCase()}-${slug(groupKey)}` : sameUnit ? `${cca3.toLowerCase()}-${slug(p.name)}` : slug(p.adm1_code || `${cca3}-${p.name}`);
    kept.push({
      type: "Feature",
      properties: { key, n: en, ...(de && de !== en ? { d: de } : {}) },
      geometry: { type: "MultiPolygon", coordinates: polygons },
    });
  }
  if (!kept.length) { report.push(`${cca3}: no regions`); continue; }
  if (dropped.size) report.push(`${cca3}: left out ${[...dropped].slice(0, 6).join(", ")}${dropped.size > 6 ? ` +${dropped.size - 6}` : ""}`);

  // Resolution scaled to the country: about 1/1500 of its city span (120 m to 4 km).
  const lats = cities.map((c) => c.la), lngs = cities.map((c) => unwrap(c.lo, cities[0].lo));
  const spanKm = Math.max(150, geoDistance([Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]) * EARTH_KM);
  // Each listed city's region is decided on the full-detail outlines and
  // stored with the file, so simplification can never move a city across a
  // border (Manhattan vs New Jersey); pins are matched against the simplified
  // outlines at play time.
  const interval = Math.round(Math.min(4000, Math.max(120, (spanKm * 1000) / 1500)));
  const out = await mapshaper.applyCommands(
    `-i in.json -dissolve key copy-fields=n,d -simplify interval=${interval} keep-shapes -clean -rename-layers regions -o out.json format=topojson quantization=40000 id-field=key`,
    { "in.json": { type: "FeatureCollection", features: kept } },
  );
  const topo = JSON.parse(String(out["out.json"]));
  const regions = feature(topo, topo.objects.regions).features;
  const regionIds = new Set(regions.map((r) => String(r.id)));
  topo.cities = {};
  for (const city of cities) {
    const key = kept.find((f) => polygonsOf(f.geometry).some((polygon) => inPolygon([city.lo, city.la], polygon)))?.properties.key;
    if (key && regionIds.has(key)) topo.cities[city.n] = key;
  }
  const text = JSON.stringify(topo);

  // Which region holds each listed city?
  const misses = [];
  const doubles = [];
  for (const city of cities) {
    const hits = regions.filter((r) => polygonsOf(r.geometry).some((polygon) => inPolygon([city.lo, city.la], polygon)));
    if (hits.length === 0) misses.push(city.n);
    else if (topo.cities[city.n] && !hits.some((r) => String(r.id) === topo.cities[city.n])) misses.push(`${city.n} (drawn across a border)`);
    if (hits.length > 1) doubles.push(city.n);
  }
  writeFileSync(new URL(`${cca3}.json`, outDir), text);
  totalBytes += Buffer.byteLength(text);
  manifest.countries[cca3] = {
    regions: regions.length,
    bytes: Buffer.byteLength(text),
    ...(misses.length ? { outside: misses } : {}),
    ...(doubles.length ? { overlapping: doubles } : {}),
  };
}

writeFileSync(new URL("manifest.json", outDir), JSON.stringify(manifest, null, 1) + "\n");
const files = readdirSync(outDir).filter((name) => /^[A-Z]{3}\.json$/.test(name));
const sizes = Object.values(manifest.countries).map((c) => c.bytes).sort((a, b) => a - b);
const outside = Object.values(manifest.countries).reduce((sum, c) => sum + (c.outside?.length ?? 0), 0);
const cityCount = Object.values(cityData.countries).reduce((sum, list) => sum + list.length, 0);
console.log(report.join("\n"));
console.log(`files: ${files.length}, total ${(totalBytes / 1024).toFixed(0)} KB, median ${(sizes[sizes.length >> 1] / 1024).toFixed(1)} KB, max ${(sizes[sizes.length - 1] / 1024).toFixed(1)} KB`);
console.log(`cities outside every region: ${outside} of ${cityCount} (${((outside / cityCount) * 100).toFixed(2)} %)`);

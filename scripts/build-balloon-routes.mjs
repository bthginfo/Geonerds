// Builds the routes of Balloon Voyage (src/games/balloon-voyage).
//
// Usage:
//   node scripts/build-balloon-routes.mjs --tiles            lists the elevation tiles the routes need (z/x/y)
//   node scripts/build-balloon-routes.mjs <tile-dir>         writes public/balloon/*.json and the route index
//   node scripts/build-balloon-routes.mjs <tile-dir> --dry   only prints the countries of every route
//
// Sources:
// - Elevation: Mapzen terrain tiles on AWS Open Data, zoom 6, "terrarium" encoding,
//   https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/{x}/{y}.png saved as <tile-dir>/{x}-{y}.png.
//   At this zoom the tiles hold ETOPO1 (NOAA) for the sea floor and GMTED2010 (USGS) for land.
// - Borders: Natural Earth 10m (public/geo/countries-10m.json), lakes: public/geo/waters.json
// - Ground colour and city lights: NASA Blue Marble and Black Marble (public/geo/globe)
// - Cities: Natural Earth populated places (src/data/country-cities.json)
//
// A route is a smooth line through its stops. Its countries follow each other in the real order;
// only the pace is even: every country lasts between LEG_MIN and LEG_MAX seconds, whatever its width.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { feature, merge as union } from "topojson-client";

const root = new URL("../", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, root)));
const ZOOM = 6, STEP_KM = 2, EARTH = 6371;
/** Seconds between two borders at base speed. */
const LEG_MIN = 7.6, LEG_MAX = 12;
/** Countries crossed on a shorter line than this are passed without a ring. */
const SLIVER_KM = 48;
/** Samples per second: ground, then three ridges further and further away. */
const RATE = 12, RIDGE_RATES = [8, 6, 4];
const RIDGE_BANDS = [[14, 26, 38, 50, 64], [85, 105, 130, 155, 185, 215], [245, 280, 320, 365, 410, 460, 520]];
/** Seconds of landscape before the first and after the last city. */
const PRE = 5, POST = 9;

/** [latitude, longitude] or [latitude, longitude, "en", "de"] for a stop that is worth a postcard. */
const ROUTES = [
  { id: "lisbon-istanbul", from: ["Lisbon", "Lissabon"], to: ["Istanbul", "Istanbul"], stops: [[38.72, -9.14], [39.6, -6.9], [40.42, -3.7], [41.65, -0.9], [42.63, 0.66], [43.4, 2.6], [43.95, 4.8], [44.9, 6.4], [45.3, 8.6], [45.5, 10.8], [45.55, 12.6], [46.1, 14.5], [46.55, 16.4], [47.4, 19.0], [46.8, 21.8], [45.6, 24.5], [44.5, 26.1], [43.0, 27.1], [41.9, 27.9], [41.01, 28.98]] },
  { id: "reykjavik-kyiv", from: ["Reykjavik", "Reykjavík"], to: ["Kyiv", "Kiew"], stops: [[64.15, -21.94], [64.3, -17.0], [62.6, -9], [60.35, -1.25], [60.6, 5.5], [61.5, 8.3], [60.3, 12.0], [59.4, 17.6], [60.3, 21.5], [60.35, 24.6], [58.9, 25.6], [57.0, 25.0], [55.4, 25.2], [54.0, 27.0], [52.3, 29.4], [50.45, 30.52]] },
  { id: "dublin-athens", from: ["Dublin", "Dublin"], to: ["Athens", "Athen"], stops: [[53.35, -6.26], [53.07, -4.08], [51.9, -1.2], [50.75, 2.1], [50.75, 4.4], [50.3, 7.2], [48.9, 9.6], [47.5, 11.0], [46.75, 11.8], [46.3, 13.2], [46.05, 14.8], [45.5, 16.4], [44.2, 17.9], [43.2, 19.0], [42.4, 19.4], [41.2, 20.0], [39.7, 21.3], [38.53, 22.62], [37.98, 23.73]] },
  { id: "amsterdam-odesa", from: ["Amsterdam", "Amsterdam"], to: ["Odesa", "Odessa"], stops: [[52.37, 4.9], [52.5, 9.5], [52.3, 12.9], [50.5, 14.3], [50.0, 15.8], [50.6, 18.2], [49.9, 20.0], [49.17, 20.1], [48.6, 20.9], [47.6, 21.3], [46.9, 23.6], [47.1, 26.2], [47.1, 28.5], [46.48, 30.72]] },
  { id: "rome-kyiv", keep: ["HRV"], from: ["Rome", "Rom"], to: ["Kyiv", "Kiew"], stops: [[41.9, 12.5], [42.45, 13.55], [43.35, 15.9], [43.85, 17.5], [44.2, 19.3], [43.9, 21.4], [43.0, 23.6], [43.2, 25.4], [44.6, 26.3], [46.2, 27.3], [47.1, 28.6], [48.6, 29.8], [50.45, 30.52]] },
  { id: "copenhagen-tehran", from: ["Copenhagen", "Kopenhagen"], to: ["Tehran", "Teheran"], stops: [[55.9, 12.2], [55.7, 13.6], [55.0, 16.3], [54.0, 19.4], [54.5, 23.6], [53.8, 27.0], [52.2, 30.4], [50.6, 33.4], [49.9, 37.0], [47.4, 39.9], [44.9, 41.6], [43.35, 42.44], [42.2, 43.6], [40.6, 44.6], [38.9, 46.6], [37.4, 48.4], [35.95, 52.1], [35.69, 51.39]] },
  { id: "london-kinshasa", from: ["London", "London"], to: ["Kinshasa", "Kinshasa"], stops: [[51.5, -0.12], [48.86, 2.3], [45.5, 2.8], [42.5, 2.0], [41.4, 1.6], [39.6, 2.6], [36.6, 3.4], [32.5, 3.8], [23.29, 5.54], [17.6, 8.3], [12.5, 8.6], [9.1, 7.9], [6.6, 11.4], [3.9, 12.6], [1.0, 15.6], [-2.2, 17.4], [-3.9, 16.7], [-4.4, 15.35]] },
  { id: "casablanca-baghdad", from: ["Casablanca", "Casablanca"], to: ["Baghdad", "Bagdad"], stops: [[33.57, -7.59], [32.4, -5.6], [33.5, -2.6], [35.3, 2.2], [35.6, 6.6], [35.2, 9.6], [33.2, 12.6], [31.4, 17.0], [31.6, 21.9], [30.6, 26.6], [29.98, 31.13], [29.4, 33.4], [30.35, 34.85], [30.33, 35.44], [31.75, 37.2], [32.75, 39.2], [33.2, 41.8], [33.31, 44.37]] },
  { id: "dakar-djibouti", keep: ["CMR"], from: ["Dakar", "Dakar"], to: ["Djibouti", "Dschibuti"], stops: [[14.72, -17.47], [14.1, -13.6], [13.2, -8.6], [12.5, -3.2], [12.7, 0.2], [13.6, 3.4], [12.7, 8.2], [12.2, 13.0], [12.6, 17.2], [12.95, 24.0], [13.8, 30.0], [15.1, 36.2], [15.2, 38.8], [13.9, 40.4], [12.2, 41.6], [11.55, 43.1]] },
  { id: "dakar-lagos", keep: ["GMB"], from: ["Dakar", "Dakar"], to: ["Lagos", "Lagos"], stops: [[14.72, -17.47], [13.4, -15.9], [12.4, -15.2], [11.2, -13.4], [9.6, -11.8], [8.0, -11.0], [6.9, -9.8], [7.0, -7.4], [6.8, -5.0], [7.0, -1.8], [7.1, 0.6], [7.3, 1.9], [7.2, 3.3], [6.52, 3.38]] },
  { id: "abidjan-addis", from: ["Abidjan", "Abidjan"], to: ["Addis Ababa", "Addis Abeba"], stops: [[5.36, -4.01], [6.7, -1.62], [7.3, 0.75], [7.6, 2.2], [8.6, 6.4], [7.6, 10.6], [6.2, 13.4], [6.0, 18.0], [6.9, 23.0], [7.2, 28.4], [7.3, 33.4], [8.4, 36.8], [9.03, 38.74]] },
  { id: "capetown-cairo", from: ["Cape Town", "Kapstadt"], to: ["Cairo", "Kairo"], stops: [[-33.93, 18.42], [-32.2, 20.6], [-28.6, 24.0], [-24.5, 25.7], [-21.2, 26.0], [-17.92, 26.3], [-14.6, 28.6], [-10.9, 31.6], [-7.6, 34.2], [-3.07, 37.35], [0.4, 37.2], [4.8, 37.6], [9.0, 38.7], [13.0, 37.6], [15.8, 33.8], [22.34, 31.63], [25.7, 32.3], [30.04, 31.24]] },
  { id: "windhoek-antananarivo", from: ["Windhoek", "Windhuk"], to: ["Antananarivo", "Antananarivo"], stops: [[-22.56, 17.07], [-20.6, 20.2], [-19.6, 23.6], [-19.6, 27.4], [-18.0, 31.0], [-16.4, 33.6], [-15.3, 35.2], [-14.9, 39.2], [-16.6, 42.2], [-19.9, 44.8], [-18.88, 47.5]] },
  { id: "luanda-mogadishu", from: ["Luanda", "Luanda"], to: ["Mogadishu", "Mogadischu"], stops: [[-8.84, 13.23], [-8.2, 16.4], [-5.9, 21.4], [-3.6, 26.2], [-3.4, 29.7], [-2.3, 30.2], [-0.6, 30.7], [0.5, 32.7], [1.1, 34.6], [-0.15, 37.3], [0.6, 40.4], [2.05, 45.32]] },
  { id: "athens-addis", keep: ["LBN"], from: ["Athens", "Athen"], to: ["Addis Ababa", "Addis Abeba"], stops: [[37.98, 23.73], [36.4, 25.46], [35.2, 29.5], [34.92, 32.9], [33.95, 35.6], [33.4, 37.0], [31.5, 38.0], [28.0, 38.8], [21.6, 40.3], [17.2, 43.4], [15.3, 44.0], [13.4, 43.9], [11.8, 42.6], [10.4, 40.6], [9.03, 38.74]] },
  { id: "istanbul-ulaanbaatar", from: ["Istanbul", "Istanbul"], to: ["Ulaanbaatar", "Ulaanbaatar"], stops: [[41.01, 28.98], [40.0, 32.8], [38.7, 34.9], [40.2, 40.2], [41.5, 43.6], [41.2, 45.6], [40.4, 49.6], [39.4, 54.0], [38.2, 59.0], [39.3, 64.2], [39.6, 67.2], [38.9, 70.4], [40.2, 73.0], [41.7, 75.4], [43.1, 77.6], [44.3, 81.4], [43.9, 87.6], [46.6, 95.4], [47.9, 106.9]] },
  { id: "moscow-mumbai", from: ["Moscow", "Moskau"], to: ["Mumbai", "Mumbai"], stops: [[55.75, 37.62], [53.2, 50.1], [47.8, 57.4], [44.0, 62.4], [40.3, 66.6], [38.6, 68.7], [36.2, 69.6], [34.4, 70.4], [32.6, 72.8], [30.0, 75.4], [27.17, 78.04], [22.7, 75.9], [19.08, 72.88]] },
  { id: "kuwait-kathmandu", keep: ["BHR"], from: ["Kuwait City", "Kuwait-Stadt"], to: ["Kathmandu", "Kathmandu"], stops: [[29.37, 47.98], [27.4, 48.7], [26.12, 50.54], [25.4, 51.2], [24.5, 53.6], [25.0, 55.25], [23.4, 57.8], [24.0, 61.8], [25.2, 66.9], [26.5, 72.6], [27.6, 78.4], [28.6, 82.6], [28.6, 83.9], [27.72, 85.32]] },
  { id: "delhi-hanoi", from: ["Delhi", "Delhi"], to: ["Hanoi", "Hanoi"], stops: [[28.61, 77.21], [28.7, 81.2], [28.5, 84.0], [27.75, 86.8], [27.45, 88.3], [27.4, 90.3], [25.9, 91.4], [24.6, 91.6], [24.4, 93.6], [22.6, 96.0], [20.9, 100.4], [20.2, 102.4], [21.03, 105.85]] },
  { id: "seoul-colombo", from: ["Seoul", "Seoul"], to: ["Colombo", "Colombo"], stops: [[37.57, 126.98], [35.4, 122.6], [31.2, 119.6], [26.2, 111.2], [22.0, 106.2], [19.6, 102.9], [18.7, 99.0], [17.4, 96.0], [14.4, 88.0], [12.4, 79.6], [9.6, 78.4], [7.9, 80.7], [6.93, 79.86]] },
  { id: "hanoi-darwin", keep: ["SGP"], from: ["Hanoi", "Hanoi"], to: ["Darwin", "Darwin"], stops: [[21.03, 105.85], [18.9, 103.4], [16.2, 103.0], [13.6, 103.7], [12.0, 105.0], [8.0, 103.6], [4.4, 102.3], [1.9, 103.2], [1.35, 103.8], [-2.6, 104.9], [-6.6, 106.7], [-7.54, 110.44], [-8.34, 115.5], [-8.62, 121.2], [-8.85, 125.9], [-10.6, 128.6], [-12.46, 130.84]] },
  { id: "perth-tokyo", from: ["Perth", "Perth"], to: ["Tokyo", "Tokio"], stops: [[-31.95, 115.86], [-22.6, 118.2], [-14.0, 118.6], [-8.41, 116.46], [-3.0, 114.6], [1.6, 113.4], [4.6, 114.6], [6.07, 116.56], [10.3, 122.4], [16.2, 121.2], [22.4, 125.6], [28.4, 129.5], [32.88, 131.1], [34.7, 135.5], [35.36, 138.73], [35.68, 139.69]] },
  { id: "manila-auckland", from: ["Manila", "Manila"], to: ["Auckland", "Auckland"], stops: [[14.6, 120.98], [10.8, 123.4], [6.99, 125.27], [2.0, 131.5], [-3.6, 136.2], [-5.6, 142.4], [-6.2, 147.4], [-6.4, 155.4], [-9.5, 160.0], [-15.3, 166.9], [-17.7, 177.9], [-28.0, 177.4], [-36.0, 174.4], [-36.85, 174.76]] },
  { id: "tokyo-tashkent", from: ["Tokyo", "Tokio"], to: ["Tashkent", "Taschkent"], stops: [[35.68, 139.69], [35.4, 137.6], [35.2, 133.2], [36.9, 128.4], [37.2, 124.4], [40.36, 116.02], [43.6, 111.0], [47.0, 103.0], [49.6, 92.4], [50.2, 87.2], [48.6, 82.8], [44.6, 78.6], [42.3, 77.2], [41.6, 73.6], [41.2, 71.2], [41.3, 69.24]] },
  { id: "vancouver-bogota", from: ["Vancouver", "Vancouver"], to: ["Bogotá", "Bogotá"], stops: [[49.6, -123.4], [50.2, -119.0], [48.2, -114.6], [44.43, -110.59], [39.9, -106.2], [35.0, -105.8], [28.4, -105.6], [22.6, -102.4], [19.1, -98.6], [16.9, -95.6], [15.0, -91.4], [13.85, -89.0], [14.2, -87.2], [12.6, -85.8], [10.2, -84.2], [8.6, -81.6], [8.2, -77.6], [6.3, -75.5], [4.71, -74.07]] },
  { id: "miami-paramaribo", from: ["Miami", "Miami"], to: ["Paramaribo", "Paramaribo"], stops: [[25.76, -80.19], [22.9, -82.2], [21.4, -78.4], [18.15, -77.2], [18.4, -74.0], [18.8, -71.0], [16.6, -69.0], [10.3, -66.9], [8.2, -65.0], [5.97, -62.54], [5.3, -59.6], [5.0, -57.0], [5.85, -55.2]] },
  { id: "quito-rio", from: ["Quito", "Quito"], to: ["Rio de Janeiro", "Rio de Janeiro"], stops: [[-0.18, -78.47], [-1.47, -78.8], [-5.4, -78.6], [-9.12, -77.6], [-13.16, -72.55], [-15.9, -69.4], [-18.4, -67.6], [-20.2, -67.6], [-22.6, -68.2], [-24.6, -68.5], [-27.1, -67.0], [-31.4, -64.2], [-33.2, -60.4], [-32.6, -56.6], [-30.0, -54.7], [-26.0, -53.9], [-24.6, -49.4], [-22.91, -43.17]] },
  { id: "bogota-montevideo", from: ["Bogotá", "Bogotá"], to: ["Montevideo", "Montevideo"], stops: [[4.71, -74.07], [2.2, -76.4], [-0.68, -78.44], [-4.4, -79.0], [-9.12, -77.6], [-13.2, -73.4], [-15.6, -70.2], [-16.6, -68.0], [-18.8, -64.6], [-20.6, -60.6], [-23.4, -58.2], [-25.6, -56.4], [-27.9, -56.6], [-31.4, -56.6], [-34.9, -56.16]] },
  { id: "santiago-portofspain", from: ["Santiago", "Santiago de Chile"], to: ["Port of Spain", "Port of Spain"], stops: [[-33.45, -70.67], [-32.65, -70.01], [-28.4, -66.8], [-23.6, -65.2], [-19.6, -64.6], [-16.0, -63.6], [-11.6, -62.8], [-3.1, -60.3], [0.6, -59.9], [4.0, -59.0], [6.0, -60.2], [8.1, -62.3], [10.45, -61.3], [10.65, -61.5]] },
  { id: "rio-lisbon", keep: ["CPV"], from: ["Rio de Janeiro", "Rio de Janeiro"], to: ["Lisbon", "Lissabon"], stops: [[-22.91, -43.17], [-14.0, -40.6], [-7.6, -35.6], [4.0, -27.4], [15.08, -23.62], [14.75, -17.2], [15.6, -14.6], [18.6, -12.2], [21.3, -11.0], [24.8, -7.4], [28.2, -5.6], [31.06, -7.0], [33.9, -5.6], [36.6, -5.2], [37.5, -6.2], [38.72, -9.14]] },
  { id: "barcelona-warsaw", keep: ["AND", "LIE"], from: ["Barcelona", "Barcelona"], to: ["Warsaw", "Warschau"], stops: [[41.39, 2.17], [42.54, 1.56], [43.9, 3.2], [45.83, 6.86], [46.1, 7.75], [46.55, 8.1], [47.14, 9.54], [47.2, 11.4], [47.2, 13.1], [48.2, 16.3], [48.6, 18.2], [49.15, 20.0], [50.06, 19.95], [52.23, 21.01]] },
  { id: "luxembourg-valletta", keep: ["MCO", "VAT"], pass: [["VAT", 41.9022, 12.4533]], from: ["Luxembourg", "Luxemburg"], to: ["Valletta", "Valletta"], stops: [[49.61, 6.13], [48.2, 7.1], [46.95, 7.45], [46.0, 7.66], [45.07, 7.69], [43.74, 7.4], [42.2, 9.1], [42.4, 11.0], [41.9022, 12.4533], [40.85, 14.4], [39.0, 16.3], [37.75, 14.99], [35.88, 14.42]] },
  { id: "zurich-thessaloniki", keep: ["SMR"], from: ["Zurich", "Zürich"], to: ["Thessaloniki", "Thessaloniki"], stops: [[47.37, 8.54], [46.5, 9.7], [46.41, 11.84], [45.44, 12.33], [43.937, 12.443], [43.5, 16.4], [43.4, 17.9], [42.8, 19.0], [42.0, 19.9], [41.6, 21.2], [40.64, 22.94]] },
  { id: "rome-saotome", keep: ["MLT", "GNQ", "STP"], from: ["Rome", "Rom"], to: ["São Tomé", "São Tomé"], stops: [[41.9, 12.5], [40.6, 14.6], [37.75, 14.99], [35.89, 14.44], [32.6, 14.0], [26.7, 13.3], [20.5, 12.6], [16.6, 11.6], [12.0, 12.6], [8.4, 13.2], [3.87, 11.52], [1.6, 10.6], [0.1, 10.6], [0.4, 9.45], [0.24, 6.6]] },
  { id: "capetown-colombo", keep: ["LSO", "SWZ", "COM", "MUS", "SYC", "MDV"], from: ["Cape Town", "Kapstadt"], to: ["Colombo", "Colombo"], stops: [[-33.93, 18.42], [-32.3, 22.5], [-29.55, 28.6], [-28.6, 30.4], [-26.5, 31.5], [-23.2, 33.6], [-19.0, 35.4], [-15.0, 40.6], [-11.72, 43.34], [-14.4, 48.7], [-20.28, 57.57], [-12.5, 57.6], [-4.68, 55.47], [-1.5, 63.0], [4.191, 73.508], [6.3, 77.4], [6.92, 79.96]] },
  { id: "guatemala-bridgetown", keep: ["BLZ", "BHS", "KNA", "ATG", "DMA", "LCA", "VCT", "GRD", "BRB"], from: ["Guatemala City", "Guatemala-Stadt"], to: ["Bridgetown", "Bridgetown"], stops: [[14.63, -90.51], [17.22, -89.62], [17.3, -88.6], [20.68, -88.57], [22.6, -83.7], [22.9, -81.5], [24.5, -78.0], [23.2, -75.4], [19.6, -71.6], [18.7, -69.4], [17.0, -66.0], [17.33, -62.76], [17.08, -61.79], [15.44, -61.36], [13.9, -60.97], [13.26, -61.19], [12.12, -61.68], [13.14, -59.56]] },
  { id: "suva-manila", keep: ["TON", "WSM", "TUV", "KIR", "NRU", "MHL", "FSM", "PLW"], from: ["Suva", "Suva"], to: ["Manila", "Manila"], stops: [[-18.0, 178.2], [-21.17, -175.2], [-13.63, -172.44], [-8.502, 179.205], [-1.204, 174.752], [-0.521, 166.933], [5.909, 169.662], [6.883, 158.234], [7.42, 151.8], [7.515, 134.58], [9.8, 125.5], [12.4, 122.6], [14.6, 120.98]] },
  { id: "almaty-manila", keep: ["JPN"], from: ["Almaty", "Almaty"], to: ["Manila", "Manila"], stops: [[43.24, 76.95], [44.6, 81.5], [46.2, 88.0], [46.9, 96.0], [47.9, 106.9], [44.0, 112.0], [40.4, 116.6], [41.6, 123.4], [42.0, 128.0], [39.03, 125.75], [37.57, 126.98], [33.36, 126.53], [26.6, 128.0], [22.0, 124.5], [17.0, 121.2], [14.6, 120.98]] },
  { id: "around-the-world", tour: true, from: ["London", "London"], to: ["London", "London"], stops: [[51.5, -0.12], [48.86, 2.29], [45.83, 6.86], [43.6, 11.0], [41.95, 12.9], [40.9, 15.4], [38.6, 21.6], [36.2, 25.4], [30.2, 30.9], [26.6, 33.4], [21.2, 39.8], [15.6, 44.4], [15.6, 52.0], [18.9, 72.9], [22.4, 88.0], [18.6, 95.6], [14.6, 100.4], [13.0, 104.4], [11.6, 107.6], [21.9, 112.4], [27.8, 118.6], [34.4, 134.6], [35.36, 138.73], [42.0, 165.0], [44.0, -165.0], [38.4, -124.6], [37.8, -119.5], [39.6, -106.0], [41.6, -88.0], [40.71, -74.2], [47.0, -45.0], [53.0, -9.4], [53.2, -6.4], [52.4, -3.6], [51.5, -0.12]] },
];

// ---------- geometry
const rad = Math.PI / 180;
const vec = ([lat, lng]) => [Math.cos(lat * rad) * Math.cos(lng * rad), Math.cos(lat * rad) * Math.sin(lng * rad), Math.sin(lat * rad)];
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const place = ([x, y, z]) => [Math.asin(z) / rad, Math.atan2(y, x) / rad];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const km = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) * EARTH;
const along = (from, heading, distance) => unit(from.map((x, i) => x * Math.cos(distance / EARTH) + heading[i] * Math.sin(distance / EARTH)));

/** Centripetal Catmull-Rom on the sphere, resampled every STEP_KM. */
function smooth(stops) {
  const p = stops.map(vec), raw = [];
  const at = (i) => (i < 0 ? unit(p[0].map((x, k) => 2 * x - p[1][k])) : i >= p.length ? unit(p[p.length - 1].map((x, k) => 2 * x - p[p.length - 2][k])) : p[i]);
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const t1 = Math.sqrt(km(a, b)) || 1, t2 = t1 + (Math.sqrt(km(b, c)) || 1), t3 = t2 + (Math.sqrt(km(c, d)) || 1);
    const steps = Math.max(8, Math.ceil(km(b, c) / STEP_KM));
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      const mix = (u, v, ta, tb) => u.map((x, k) => (x * (tb - t) + v[k] * (t - ta)) / (tb - ta));
      const a1 = mix(a, b, 0, t1), a2 = mix(b, c, t1, t2), a3 = mix(c, d, t2, t3);
      const b1 = mix(a1, a2, 0, t2), b2 = mix(a2, a3, t1, t3);
      raw.push(unit(mix(b1, b2, t1, t2)));
    }
  }
  raw.push(p[p.length - 1]);
  const line = [raw[0]];
  let last = raw[0], rest = STEP_KM;
  for (let i = 1; i < raw.length; i++) {
    let gap = km(last, raw[i]);
    while (gap >= rest) { last = unit(last.map((x, k) => x + (raw[i][k] - x) * (rest / gap))); line.push(last); gap = km(last, raw[i]); rest = STEP_KM; }
    rest -= gap; last = raw[i];
  }
  return line;
}

const topo = read("public/geo/countries-10m.json"), info = read("src/data/countries.json");
const byCcn3 = new Map(info.filter((c) => c.ccn3).map((c) => [String(c.ccn3), c.cca3]));
const NAMES = { Somaliland: "SOM", "N. Cyprus": "CYP", Dhekelia: "CYP", Akrotiri: "CYP", "Cyprus U.N. Buffer Zone": "CYP", Baikonur: "KAZ", "USNB Guantanamo Bay": "CUB" };
const rings = [];
for (const item of feature(topo, topo.objects.countries).features) {
  const owner = byCcn3.get(String(item.id)) ?? NAMES[item.properties.name] ?? `?${item.properties.name}`;
  for (const polygon of item.geometry.type === "Polygon" ? [item.geometry.coordinates] : item.geometry.coordinates) {
    const [outer, ...holes] = polygon;
    // Islands on the date line: keep them in one piece by counting on beyond 180 degrees.
    if (Math.max(...outer.map((q) => q[0])) - Math.min(...outer.map((q) => q[0])) > 180) for (const q of outer) if (q[0] < 0) q[0] += 360;
    const xs = outer.map((q) => q[0]), ys = outer.map((q) => q[1]);
    rings.push({ owner, outer, holes, w: Math.min(...xs), e: Math.max(...xs), s: Math.min(...ys), n: Math.max(...ys) });
  }
}
const inRing = (ring, x, y) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit;
  return hit;
};
const hit = (r, lat, lng) => lng >= r.w && lng <= r.e && lat >= r.s && lat <= r.n && inRing(r.outer, lng, lat) && !r.holes.some((hole) => inRing(hole, lng, lat));
const inside = (list, lat, lng) => list.find((r) => hit(r, lat, lng) || (lng < 0 && r.e > 180 && hit(r, lat, lng + 360)));
const lakes = read("public/geo/waters.json").filter((w) => w.kind === "lake").flatMap((w) => (w.geometry.type === "Polygon" ? [w.geometry.coordinates] : w.geometry.coordinates).map(([outer, ...holes]) => {
  const xs = outer.map((q) => q[0]), ys = outer.map((q) => q[1]);
  return { owner: w.name, outer, holes, w: Math.min(...xs), e: Math.max(...xs), s: Math.min(...ys), n: Math.max(...ys) };
}));

// ---------- the line of a route and its countries
function trace(route) {
  const line = smooth(route.stops);
  const owners = line.map((v) => { const [lat, lng] = place(v); return inside(rings, lat, lng)?.owner ?? null; });
  // Countries smaller than a step of the line, such as the Vatican, are set by hand.
  for (const [owner, ...spot] of route.pass ?? []) { const v = vec(spot); let near = 0; line.forEach((x, i) => { if (dot(x, v) > dot(line[near], v)) near = i; }); owners[near] = owners[near + 1] = owner; }
  let runs = [];
  owners.forEach((owner, i) => { const last = runs[runs.length - 1]; if (last && last.owner === owner) last.to = i + 1; else runs.push({ owner, from: i, to: i + 1 }); });
  runs = runs.filter((run) => run.owner && !run.owner.startsWith("?")).map((run) => ({ ...run, land: (run.to - run.from) * STEP_KM, skip: [] }));
  const merge = () => { for (let i = runs.length - 1; i > 0; i--) if (runs[i].owner === runs[i - 1].owner) { const [b] = runs.splice(i, 1), a = runs[i - 1]; a.to = b.to; a.land += b.land; a.skip.push(...b.skip); } };
  merge();
  const keep = new Set(route.keep ?? []), skipped = [];
  for (;;) {
    // Shortest crossing first; what it separated may belong together again.
    const least = runs.map((run, i) => ({ run, i })).filter(({ run, i }) => i > 0 && i < runs.length - 1 && !keep.has(run.owner) && run.land < SLIVER_KM).sort((a, b) => a.run.land - b.run.land)[0];
    if (!least) break;
    skipped.push(`${least.run.owner} ${least.run.land}`);
    runs[least.i - 1].skip.push(least.run.owner, ...least.run.skip);
    runs.splice(least.i, 1);
    merge();
  }
  // A country that must stay but shows up as two slivers in a row of borders is one stop only.
  const legs = runs.map((run, i) => ({ owner: run.owner, from: i ? run.from : 0, skip: run.skip }));
  legs.forEach((leg, i) => { leg.to = legs[i + 1]?.from ?? line.length - 1; });
  return { line, owners, legs, skipped };
}

const [dir, flag] = process.argv.slice(2);
const both = (route) => [route, { ...route, id: route.tour ? `${route.id}-west` : route.id.split("-").reverse().join("-"), from: route.to, to: route.from, stops: [...route.stops].reverse() }];
const all = ROUTES.flatMap(both);

const n = 2 ** ZOOM;
const pixel = (lat, lng) => {
  const x = ((lng + 180) / 360) * n * 256, y = ((1 - Math.log(Math.tan(lat * rad) + 1 / Math.cos(lat * rad)) / Math.PI) / 2) * n * 256;
  return [((x % (n * 256)) + n * 256) % (n * 256), y];
};

if (dir === "--tiles") {
  const tiles = new Set();
  for (const route of ROUTES) {
    const line = smooth(route.stops);
    for (let i = 0; i < line.length - 1; i += 12) {
      const heading = unit(cross(cross(line[i], line[i + 1]), line[i])), side = cross(line[i], heading);
      for (const d of [-520, -300, -120, 0, 120, 300, 520]) { const [lat, lng] = place(along(line[i], side, d)); const [x, y] = pixel(Math.max(-80, Math.min(80, lat)), lng); tiles.add(`${Math.floor(x / 256)}-${Math.floor(y / 256)}`); }
    }
    for (const end of [0, 1]) {
      const list = end ? line.slice(-2) : line.slice(0, 2).reverse(), heading = unit(cross(cross(list[0], list[1]), list[0])), side = cross(list[0], heading);
      for (let ahead = 0; ahead <= 1500; ahead += 150) for (const d of [-520, -260, 0, 260, 520]) { const [lat, lng] = place(along(along(list[1], heading, ahead), side, d)); const [x, y] = pixel(lat, lng); tiles.add(`${Math.floor(x / 256)}-${Math.floor(y / 256)}`); }
    }
  }
  console.log([...tiles].join("\n"));
  process.exit(0);
}
// ---------- places worth a postcard: lat, lng, kind (p peak, c city, s sight, n nature, w water, d desert; capital letter = large area), names, drawing
const PLACES = `
39.86,-4.02,c,Toledo|Toledo
42.51,1.52,c,Andorra la Vella|Andorra la Vella
45.976,7.658,p,Matterhorn|Matterhorn
46.537,7.962,p,Jungfrau|Jungfrau
46.95,7.45,c,Bern|Bern
47.074,12.694,p,Grossglockner|Großglockner
48.21,16.37,c,Vienna|Wien
47.678,8.615,w,Rhine Falls|Rheinfall,falls
46.97,8.5,w,Lake Lucerne|Vierwaldstättersee
49.935,6.2,s,Vianden Castle|Burg Vianden,castle
48.582,7.751,s,Strasbourg Cathedral|Straßburger Münster,cathedral
45.07,7.69,c,Turin|Turin
43.739,7.428,c,Monte Carlo|Monte Carlo
42.2,9.1,n,Corsica|Korsika
41.902,12.454,s,St Peter’s Basilica|Petersdom
40.82,14.43,s,Pompeii|Pompeji,temple
38.79,15.21,p,Stromboli|Stromboli
37.751,14.993,p,Mount Etna|Ätna
35.9,14.51,c,Valletta|Valletta
43.936,12.449,s,Guaita Tower|Festung Guaita,castle
41.998,21.43,c,Skopje|Skopje
40.085,22.36,p,Mount Olympus|Olymp
40.64,22.94,c,Thessaloniki|Thessaloniki
26.72,13.32,w,Ubari Lakes|Ubari-Seen
17.8,11.4,D,Ténéré Desert|Ténéré-Wüste
3.85,11.5,c,Yaoundé|Jaunde
0.39,9.45,c,Libreville|Libreville
0.118,6.565,p,Pico Cão Grande|Pico Cão Grande
-32.3,22.5,D,Great Karoo|Große Karoo
-29.2,29.4,p,Drakensberg|Drakensberge
-26.32,31.13,c,Mbabane|Mbabane
-18.77,34.5,n,Gorongosa National Park|Nationalpark Gorongosa
-15.03,40.73,s,Island of Mozambique|Ilha de Moçambique
-11.757,43.353,p,Karthala|Karthala
-20.16,57.5,c,Port Louis|Port Louis
-4.62,55.45,c,Victoria on Mahé|Victoria auf Mahé
4.175,73.51,c,Malé|Malé
17.222,-89.623,s,Tikal|Tikal,maya
17.316,-87.535,w,Great Blue Hole|Great Blue Hole
20.683,-88.568,s,Chichén Itzá|Chichén Itzá,maya
22.62,-83.71,n,Viñales Valley|Viñales-Tal
25.06,-77.34,c,Nassau|Nassau
18.48,-69.93,c,Santo Domingo|Santo Domingo
17.367,-62.8,p,Mount Liamuiga|Mount Liamuiga
17.0,-61.76,s,Nelson’s Dockyard|Nelson’s Dockyard
15.318,-61.294,w,Boiling Lake|Boiling Lake
13.81,-61.07,p,The Pitons|Die Pitons
13.33,-61.18,p,La Soufrière|La Soufrière
12.05,-61.75,c,St. George’s|St. George’s
-18.14,178.44,c,Suva|Suva
-21.137,-175.048,s,Haʻamonga ʻa Maui|Haʻamonga ʻa Maui
-13.83,-171.77,c,Apia|Apia
-8.52,179.2,n,Funafuti Atoll|Funafuti-Atoll
-1.2,174.75,n,Gilbert Islands|Gilbertinseln
6.844,158.335,s,Nan Madol|Nan Madol
7.42,151.78,w,Chuuk Lagoon|Chuuk-Lagune
7.16,134.35,n,Rock Islands of Palau|Rock Islands von Palau
47.92,106.92,c,Ulaanbaatar|Ulaanbaatar
42.006,128.055,p,Mount Paektu|Paektusan
39.02,125.75,c,Pyongyang|Pjöngjang
33.362,126.529,p,Hallasan|Hallasan
42.63,0.66,p,Aneto|Aneto
43.21,2.36,s,Carcassonne|Carcassonne,castle
43.95,4.53,s,Pont du Gard|Pont du Gard,aqueduct
44.17,5.28,p,Mont Ventoux|Mont Ventoux
44.92,6.36,p,Barre des Écrins|Barre des Écrins
45.46,9.19,c,Milan|Mailand
45.6,10.7,w,Lake Garda|Gardasee
45.44,12.33,c,Venice|Venedig
46.05,14.51,c,Ljubljana|Ljubljana
46.85,17.75,w,Lake Balaton|Plattensee
47.5,19.04,c,Budapest|Budapest
45.52,25.37,s,Bran Castle|Schloss Bran,castle
44.43,26.1,c,Bucharest|Bukarest
41.01,28.98,s,Hagia Sophia|Hagia Sophia,mosque
64.26,-21.13,n,Þingvellir|Þingvellir
64.4,-16.8,N,Vatnajökull|Vatnajökull
60.35,-1.25,n,Shetland Islands|Shetlandinseln
60.39,5.32,c,Bergen|Bergen
61.64,8.31,p,Galdhøpiggen|Galdhøpiggen
61.11,10.47,c,Lillehammer|Lillehammer
59.33,18.07,c,Stockholm|Stockholm
60.17,24.94,c,Helsinki|Helsinki
59.44,24.75,c,Tallinn|Tallinn
56.95,24.1,c,Riga|Riga
54.69,25.28,c,Vilnius|Vilnius
53.9,27.57,c,Minsk|Minsk
52.1,28.3,N,Pripyat Marshes|Prypjat-Sümpfe
50.45,30.52,c,Kyiv|Kiew
53.07,-4.08,p,Snowdon|Snowdon
51.75,-1.26,c,Oxford|Oxford
51.5,-0.12,s,Big Ben|Big Ben,bigben
51.13,1.35,n,White Cliffs of Dover|Kreidefelsen von Dover
51.21,3.22,c,Bruges|Brügge
50.85,4.35,c,Brussels|Brüssel
50.94,6.96,s,Cologne Cathedral|Kölner Dom,cathedral
49.41,8.69,c,Heidelberg|Heidelberg
47.56,10.75,s,Neuschwanstein|Neuschwanstein,castle
47.42,10.99,p,Zugspitze|Zugspitze
46.5,11.9,p,Dolomites|Dolomiten
46.38,13.84,p,Triglav|Triglav
45.81,15.98,c,Zagreb|Zagreb
43.34,17.81,s,Old Bridge of Mostar|Alte Brücke von Mostar,bridge
43.86,18.41,c,Sarajevo|Sarajevo
42.43,18.7,w,Bay of Kotor|Bucht von Kotor
41.03,20.72,w,Lake Ohrid|Ohridsee
39.72,21.63,n,Meteora|Meteora
38.48,22.5,s,Delphi|Delphi,temple
40.09,22.36,p,Mount Olympus|Olymp
37.97,23.73,s,Acropolis|Akropolis,temple
51.88,4.65,s,Kinderdijk windmills|Windmühlen von Kinderdijk,windmill
52.37,4.9,c,Amsterdam|Amsterdam
52.52,13.38,s,Brandenburg Gate|Brandenburger Tor,gate
50.09,14.42,s,Charles Bridge|Karlsbrücke,bridge
50.74,15.74,p,Giant Mountains|Riesengebirge
50.06,19.94,c,Kraków|Krakau
49.18,20.09,p,High Tatras|Hohe Tatra
46.77,23.6,c,Cluj-Napoca|Cluj-Napoca
47.01,28.86,c,Chișinău|Chișinău
46.49,30.74,s,Potemkin Stairs|Potemkinsche Treppe
41.89,12.49,s,Colosseum|Kolosseum,colosseum
42.47,13.57,p,Gran Sasso|Gran Sasso
43.51,16.44,s,Diocletian’s Palace|Diokletianspalast
42.7,23.32,c,Sofia|Sofia
43.95,25.4,w,Danube|Donau
55.69,12.6,s,Little Mermaid|Kleine Meerjungfrau
54.04,19.03,s,Malbork Castle|Marienburg,castle
53.9,21.6,w,Masurian Lakes|Masurische Seen
49.99,36.23,c,Kharkiv|Charkiw
43.36,42.44,p,Mount Elbrus|Elbrus
41.72,44.79,c,Tbilisi|Tiflis
40.35,45.35,w,Lake Sevan|Sewansee
39.7,44.3,p,Mount Ararat|Ararat
40.18,44.51,c,Yerevan|Jerewan
40.3,50.8,W,Caspian Sea|Kaspisches Meer
35.96,52.11,p,Mount Damavand|Demawend
48.86,2.29,s,Eiffel Tower|Eiffelturm,eiffel
45.77,2.96,p,Puy de Dôme|Puy de Dôme
41.4,2.17,s,Sagrada Família|Sagrada Família,sagrada
39.6,2.9,n,Mallorca|Mallorca
36.75,3.06,c,Algiers|Algier
32.49,3.67,s,M’Zab Valley|Tal des M’Zab
23.29,5.53,p,Hoggar Mountains|Hoggar-Gebirge
16.97,7.99,c,Agadez|Agadez
12,8.52,c,Kano|Kano
9.07,7.4,c,Abuja|Abuja
3.1,13,n,Dja Rainforest|Dja-Regenwald
-1.9,16.4,W,Congo River|Kongo
-4.32,15.31,c,Kinshasa|Kinshasa
34.03,-5,c,Fez|Fès
35.48,6.47,s,Timgad|Timgad,temple
35.68,10.1,s,Great Mosque of Kairouan|Große Moschee von Kairouan
33.8,10.9,n,Djerba|Djerba
32.64,14.29,s,Leptis Magna|Leptis Magna,temple
29.2,25.52,n,Siwa Oasis|Oase Siwa
29.98,31.13,s,Pyramids of Giza|Pyramiden von Gizeh,pyramids
30.5,32.35,w,Suez Canal|Sueskanal
30.33,35.44,s,Petra|Petra
31.56,35.47,w,Dead Sea|Totes Meer
32.54,44.42,s,Babylon|Babylon
33.31,44.37,c,Baghdad|Bagdad
14.7,-17.45,c,Dakar|Dakar
12.64,-8,c,Bamako|Bamako
13.9,-4.55,s,Great Mosque of Djenné|Große Moschee von Djenné
12.37,-1.52,c,Ouagadougou|Ouagadougou
12.5,2.4,n,W National Park|Nationalpark W
13.51,2.11,c,Niamey|Niamey
13,14.2,W,Lake Chad|Tschadsee
12.95,24.27,p,Marra Mountains|Marra-Berge
15.6,32.53,c,Khartoum|Khartum
15.34,38.93,c,Asmara|Asmara
13.6,40.67,p,Erta Ale|Erta Ale
14.2,40.3,D,Danakil Depression|Danakil-Senke
11.65,42.4,w,Lake Assal|Assalsee
13.45,-15.6,w,Gambia River|Gambia-Fluss
11.3,-12.3,n,Fouta Djallon|Fouta Djallon
7.6,-8.5,p,Mount Nimba|Nimba-Berge
6.81,-5.29,s,Basilica of Yamoussoukro|Basilika von Yamoussoukro
6.69,-1.62,c,Kumasi|Kumasi
7,-0.1,W,Lake Volta|Voltasee
7.19,1.99,s,Palaces of Abomey|Paläste von Abomey
6.52,3.38,c,Lagos|Lagos
5.36,-4.01,c,Abidjan|Abidjan
7.32,13.58,c,Ngaoundéré|Ngaoundéré
7.5,30.5,N,Sudd Wetlands|Sudd-Sümpfe
9.03,38.74,c,Addis Ababa|Addis Abeba
-33.96,18.41,p,Table Mountain|Tafelberg
-25.5,22.5,D,Kalahari|Kalahari
-17.92,25.86,w,Victoria Falls|Victoriafälle,falls
-3.07,37.35,p,Kilimanjaro|Kilimandscharo
-0.15,37.31,p,Mount Kenya|Mount Kenya
4,36.1,W,Lake Turkana|Turkanasee
12.03,39.04,s,Churches of Lalibela|Felsenkirchen von Lalibela
13.24,38.37,p,Simien Mountains|Simien-Gebirge
16.94,33.75,s,Pyramids of Meroë|Pyramiden von Meroe,pyramids
22.34,31.63,s,Abu Simbel|Abu Simbel
25.74,32.6,s,Valley of the Kings|Tal der Könige
-22.56,17.07,c,Windhoek|Windhuk
-19.3,22.9,w,Okavango Delta|Okavangodelta
-17.83,31.05,c,Harare|Harare
-15.95,35.6,p,Mount Mulanje|Mulanje
-20.25,44.42,n,Avenue of the Baobabs|Allee der Baobabs,baobabs
-18.88,47.51,c,Antananarivo|Antananarivo
-8.84,13.23,c,Luanda|Luanda
-9.08,16,w,Kalandula Falls|Kalandula-Fälle,falls
-3.6,29.3,w,Lake Tanganyika|Tanganjikasee
-1.95,30.06,c,Kigali|Kigali
-0.6,32.6,w,Lake Victoria|Victoriasee
1.12,34.55,p,Mount Elgon|Mount Elgon
36.39,25.46,n,Santorini|Santorin,temple
36.3,28.1,n,Rhodes|Rhodos
34.93,32.86,p,Troodos Mountains|Troodos-Gebirge
34.01,36.2,s,Baalbek|Baalbek,temple
33.51,36.3,c,Damascus|Damaskus
26.8,37.95,s,Hegra|Hegra
21.42,39.83,c,Mecca|Mekka
15.35,44.2,c,Sanaa|Sanaa
12.6,43.3,w,Bab-el-Mandeb|Bab al-Mandab
39.93,32.86,c,Ankara|Ankara
38.64,34.83,d,Cappadocia|Kappadokien
40.41,49.87,c,Baku|Baku
40.25,58.44,s,Darvaza Gas Crater|Gaskrater von Derweze
37.66,62.19,s,Merv|Merw
39.77,64.42,c,Bukhara|Buchara
39.65,66.98,s,Registan in Samarkand|Registan in Samarkand,mosque
38.94,72.02,p,Ismoil Somoni Peak|Pik Ismoil Somoni
42.4,77.2,w,Issyk-Kul|Yssykköl
42.21,80.17,p,Khan Tengri|Khan Tengri
43.24,76.9,c,Almaty|Almaty
43.8,87.6,c,Ürümqi|Ürümqi
47.6,91,P,Altai Mountains|Altai
47.2,102.8,s,Karakorum|Karakorum
47.81,107.53,s,Genghis Khan Statue|Dschingis-Khan-Statue
55.75,37.62,s,Saint Basil’s Cathedral|Basilius-Kathedrale,basil
53.2,50.1,w,Volga|Wolga
45,60,W,Aral Sea|Aralsee
45.96,63.3,s,Baikonur Cosmodrome|Weltraumbahnhof Baikonur
36,70.2,P,Hindu Kush|Hindukusch
34.53,69.17,c,Kabul|Kabul
34.08,71.15,n,Khyber Pass|Chaiberpass
31.55,74.34,c,Lahore|Lahore
31.62,74.88,s,Golden Temple|Goldener Tempel
27.17,78.04,s,Taj Mahal|Taj Mahal,taj
18.92,72.83,s,Gateway of India|Gateway of India,gate
29.38,47.99,s,Kuwait Towers|Kuwait Towers
26.05,50.5,n,Bahrain Island|Insel Bahrain
25.29,51.53,c,Doha|Doha
25.2,55.27,s,Burj Khalifa|Burj Khalifa,burj
23.59,58.4,c,Muscat|Maskat
24.86,67,c,Karachi|Karatschi
26.5,71.5,D,Thar Desert|Wüste Thar
26.92,75.8,s,Hawa Mahal in Jaipur|Hawa Mahal in Jaipur
27.47,83.28,s,Lumbini|Lumbini
28.6,83.82,p,Annapurna|Annapurna
27.7,85.32,c,Kathmandu|Kathmandu
28.66,77.24,s,Red Fort|Rotes Fort
27.99,86.93,p,Mount Everest|Mount Everest
27.7,88.15,p,Kangchenjunga|Kangchendzönga
27.49,89.36,s,Tiger’s Nest|Tigernest,pagoda
25.28,91.72,n,Cherrapunji|Cherrapunji
21.17,94.86,s,Temples of Bagan|Tempel von Bagan,stupa
21.97,96.08,c,Mandalay|Mandalay
20.35,100.08,n,Golden Triangle|Goldenes Dreieck
19.89,102.14,c,Luang Prabang|Luang Prabang
21.03,105.85,c,Hanoi|Hanoi
37.58,126.98,s,Gyeongbokgung Palace|Gyeongbokgung-Palast,pagoda
35.4,122.6,W,Yellow Sea|Gelbes Meer
31.23,121.47,c,Shanghai|Shanghai
30.13,118.17,p,Yellow Mountain|Huangshan
25.27,110.29,n,Karst hills of Guilin|Karstberge von Guilin
20.91,107.18,n,Hạ Long Bay|Hạ-Long-Bucht
18.79,98.98,c,Chiang Mai|Chiang Mai
16.8,96.15,s,Shwedagon Pagoda|Shwedagon-Pagode,stupa
14,89,W,Bay of Bengal|Golf von Bengalen
13.08,80.27,c,Chennai|Chennai
7.96,80.76,n,Sigiriya|Sigiriya
19.43,103.15,s,Plain of Jars|Ebene der Tonkrüge
13.41,103.87,s,Angkor Wat|Angkor Wat,angkor
12.5,106,W,Mekong|Mekong
3.16,101.71,s,Petronas Towers|Petronas Towers,petronas
1.28,103.86,s,Marina Bay in Singapore|Marina Bay in Singapur
-6.1,105.42,p,Krakatoa|Krakatau
-7.61,110.2,s,Borobudur|Borobudur,stupa
-7.54,110.45,p,Merapi|Merapi
-8.34,115.51,p,Mount Agung|Agung
-8.55,119.45,n,Komodo|Komodo
-8.56,125.57,c,Dili|Dili
-12.46,130.84,c,Darwin|Darwin
-31.95,115.86,c,Perth|Perth
-22.5,118.3,d,Karijini Gorges|Schluchten von Karijini
-8.41,116.46,p,Rinjani|Rinjani
1,114,N,Borneo Rainforest|Regenwald von Borneo
4.05,114.9,n,Mulu Caves|Mulu-Höhlen
6.08,116.56,p,Mount Kinabalu|Kinabalu
16.92,121.05,n,Banaue Rice Terraces|Reisterrassen von Banaue
26.5,127.9,n,Okinawa|Okinawa
32.88,131.1,p,Mount Aso|Aso
34.39,132.45,c,Hiroshima|Hiroshima
34.69,135.5,c,Osaka|Osaka
35.36,138.73,p,Mount Fuji|Fuji
35.01,135.77,s,Temples of Kyoto|Tempel von Kyoto,pagoda
14,120.99,p,Taal Volcano|Taal
10.3,123.9,c,Cebu City|Cebu City
6.99,125.27,p,Mount Apo|Mount Apo
-4.08,137.16,p,Puncak Jaya|Puncak Jaya
-5.8,145.03,p,Mount Wilhelm|Mount Wilhelm
-6.2,155.2,n,Bougainville|Bougainville
-9.43,159.95,c,Honiara|Honiara
-15.3,166.9,n,Espiritu Santo|Espiritu Santo
-17.7,177.9,n,Viti Levu|Viti Levu
-36.85,174.76,c,Auckland|Auckland
40.36,116.02,s,Great Wall of China|Chinesische Mauer,wall
39.92,116.39,s,Forbidden City|Verbotene Stadt,pagoda
43,107,D,Gobi Desert|Wüste Gobi
50.3,92.7,w,Uvs Lake|Uws Nuur
49.81,86.59,p,Belukha|Belucha
43.35,79.08,d,Charyn Canyon|Scharyn-Canyon
41.3,69.24,c,Tashkent|Taschkent
49.28,-123.12,c,Vancouver|Vancouver
50,-116.4,P,Rocky Mountains|Rocky Mountains
44.43,-110.59,n,Yellowstone|Yellowstone
43.74,-110.8,p,Grand Teton|Grand Teton
39.74,-104.99,c,Denver|Denver
35.69,-105.94,c,Santa Fe|Santa Fe
29.5,-104.8,W,Rio Grande|Rio Grande
19.69,-98.84,s,Pyramids of Teotihuacán|Pyramiden von Teotihuacán,maya
19.02,-98.62,p,Popocatépetl|Popocatépetl
17.04,-96.77,s,Monte Albán|Monte Albán,maya
15.04,-91.9,p,Tajumulco|Tajumulco
14.69,-91.2,w,Lake Atitlán|Atitlán-See
13.85,-89.63,p,Santa Ana Volcano|Vulkan Santa Ana
14.84,-89.14,s,Copán|Copán,maya
11.6,-85.4,w,Lake Nicaragua|Nicaraguasee
10.46,-84.7,p,Arenal|Arenal
9.08,-79.68,w,Panama Canal|Panamakanal
8,-77.7,n,Darién Gap|Tapón del Darién
6.24,-75.57,c,Medellín|Medellín
4.71,-74.07,c,Bogotá|Bogotá
25.5,-80.8,n,Everglades|Everglades
23.11,-82.37,c,Havana|Havanna
18.05,-76.58,p,Blue Mountains|Blue Mountains
19.57,-72.24,s,Citadelle Laferrière|Zitadelle Laferrière,castle
19.02,-71,p,Pico Duarte|Pico Duarte
14.5,-68,W,Caribbean Sea|Karibisches Meer
10.49,-66.88,c,Caracas|Caracas
8,-65,W,Orinoco|Orinoco
5.97,-62.54,w,Angel Falls|Salto Ángel,falls
5.14,-60.76,p,Mount Roraima|Roraima
5.18,-59.48,w,Kaieteur Falls|Kaieteur-Fälle,falls
5.85,-55.2,c,Paramaribo|Paramaribo
-0.18,-78.47,c,Quito|Quito
-0.68,-78.44,p,Cotopaxi|Cotopaxi
-1.47,-78.82,p,Chimborazo|Chimborazo
-9.12,-77.6,p,Huascarán|Huascarán
-13.16,-72.55,s,Machu Picchu|Machu Picchu,machu
-15.92,-69.33,w,Lake Titicaca|Titicacasee
-16.5,-68.15,c,La Paz|La Paz
-20.13,-67.49,d,Salar de Uyuni|Salar de Uyuni
-23,-68.2,D,Atacama Desert|Atacama-Wüste
-27.11,-68.54,p,Ojos del Salado|Ojos del Salado
-31.42,-64.18,c,Córdoba|Córdoba
-33.5,-61.5,N,Pampas|Pampa
-25.69,-54.44,w,Iguazú Falls|Iguazú-Wasserfälle,falls
-23.55,-46.63,c,São Paulo|São Paulo
-22.95,-43.21,s,Christ the Redeemer|Christusstatue,cristo
1.88,-76.3,s,San Agustín|San Agustín
-17.78,-63.18,c,Santa Cruz|Santa Cruz
-21.5,-60.5,N,Gran Chaco|Gran Chaco
-25.28,-57.6,c,Asunción|Asunción
-27.26,-55.53,s,Jesuit Missions|Jesuitenreduktionen
-34.9,-56.16,c,Montevideo|Montevideo
-32.65,-70.01,p,Aconcagua|Aconcagua
-23.2,-65.35,d,Quebrada de Humahuaca|Quebrada de Humahuaca
-19.59,-65.75,c,Potosí|Potosí
-3.12,-60.02,c,Manaus|Manaus
-5.5,-62,N,Amazon Rainforest|Amazonas-Regenwald
10.65,-61.5,c,Port of Spain|Port of Spain
-12.6,-41.4,n,Chapada Diamantina|Chapada Diamantina
-8.05,-34.88,c,Recife|Recife
5,-27,W,Atlantic Ocean|Atlantischer Ozean
14.95,-24.34,p,Pico do Fogo|Pico do Fogo
21.12,-11.4,d,Eye of the Sahara|Auge der Sahara
26,-6,D,Sahara|Sahara
31.06,-7.92,p,Toubkal|Toubkal
31.63,-7.99,c,Marrakesh|Marrakesch
35.97,-5.5,w,Strait of Gibraltar|Straße von Gibraltar
37.39,-5.99,c,Seville|Sevilla
38.69,-9.22,s,Belém Tower|Turm von Belém
45.83,6.87,p,Mont Blanc|Montblanc
43.77,11.26,c,Florence|Florenz
40.82,14.43,p,Mount Vesuvius|Vesuv
24,36.5,W,Red Sea|Rotes Meer
16.5,62,W,Arabian Sea|Arabisches Meer
22.57,88.36,c,Kolkata|Kolkata
13.75,100.49,c,Bangkok|Bangkok
10.82,106.63,c,Ho Chi Minh City|Ho-Chi-Minh-Stadt
22.32,114.17,c,Hong Kong|Hongkong
44,180,W,Pacific Ocean|Pazifischer Ozean
37.82,-122.48,s,Golden Gate Bridge|Golden Gate Bridge,goldengate
37.75,-119.55,n,Yosemite|Yosemite
41.88,-87.63,c,Chicago|Chicago
43.08,-79.07,w,Niagara Falls|Niagarafälle,falls
40.69,-74.04,s,Statue of Liberty|Freiheitsstatue,liberty
53.35,-6.26,c,Dublin|Dublin`.trim().split("\n").map((row) => {
  const [lat, lng, kind, names, art] = row.split(","), [en, de] = names.split("|");
  return { v: vec([+lat, +lng]), at: [+lat, +lng], kind: kind.toLowerCase(), wide: kind !== kind.toLowerCase(), name: en === de ? { en } : { en, de }, art };
});
if (!dir) throw new Error("usage: build-balloon-routes.mjs --tiles | <tile-dir> [--dry]");
if (flag === "--dry") {
  for (const route of ROUTES) {
    const { line, legs, skipped } = trace(route);
    console.log(`${route.id}: ${((line.length - 1) * STEP_KM)} km, ${legs.length - 1} gates: ${legs.map((leg) => `${leg.owner} ${(leg.to - leg.from) * STEP_KM}`).join(", ")}${skipped.length ? `   [skipped ${skipped.join(", ")}]` : ""}`);
  }
  process.exit(0);
}

// ---------- rasters
const tiles = new Map();
for (const file of readdirSync(dir)) {
  if (!file.endsWith(".png")) continue;
  const { data, info: size } = await sharp(`${dir}/${file}`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const heights = new Int16Array(256 * 256);
  for (let i = 0; i < heights.length; i++) heights[i] = Math.round(data[i * size.channels] * 256 + data[i * size.channels + 1] + data[i * size.channels + 2] / 256 - 32768);
  tiles.set(file.slice(0, -4), heights);
}
const missing = new Set();
const cell = (x, y) => {
  const wrapped = ((x % (n * 256)) + n * 256) % (n * 256), key = `${wrapped >> 8}-${y >> 8}`, tile = tiles.get(key);
  if (!tile) { missing.add(key); return 0; }
  return tile[(y & 255) * 256 + (wrapped & 255)];
};
const height = (v) => {
  const [lat, lng] = place(v), [x, y] = pixel(Math.max(-80, Math.min(80, lat)), lng), x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  return (cell(x0, y0) * (1 - fx) + cell(x0 + 1, y0) * fx) * (1 - fy) + (cell(x0, y0 + 1) * (1 - fx) + cell(x0 + 1, y0 + 1) * fx) * fy;
};
const texture = async (file, channels) => { const { data, info: size } = await sharp(new URL(`public/geo/globe/${file}`, root).pathname)[channels === 1 ? "greyscale" : "removeAlpha"]().raw().toBuffer({ resolveWithObject: true }); return { data, w: size.width, h: size.height, c: size.channels }; };
const ground = await texture("land.webp", 3), lights = await texture("lights.webp", 1);
const look = (map, v) => { const [lat, lng] = place(v), x = Math.floor(((lng + 180) / 360) * map.w) % map.w, y = Math.min(map.h - 1, Math.floor(((90 - lat) / 180) * map.h)), i = (y * map.w + x) * map.c; return Array.from({ length: Math.min(3, map.c) }, (_, k) => map.data[i + k]); };

/** s sea, l lake, i ice, d sand, r rock and gravel, a savanna, t tropical forest, m Mediterranean, p steppe, f fields and woods, b taiga, u tundra */
function biome(points, sea, metres) {
  const [lat, lng] = place(points[points.length >> 1]), A = Math.abs(lat), kind = groundKind(points, sea, metres, lat, lng), europe = lng > -12 && lng < 30 && lat > 44;
  // Olives grow where it stays mild, spruces in the mountains; eternal ice below 47 degrees is left to the snow line.
  if (kind === "i" && A < 47.6) return metres > 3400 && A < 42 ? "r" : "b";
  if (kind === "m" && (metres > 1000 || lat > (lng < 16 ? 44.6 : 43))) return lat < 41 ? "p" : metres > 1000 ? "b" : "f";
  // Iceland and Greenland are green in the satellite picture, but almost without trees.
  if (kind === "b" && lat > 59 && lng > -60 && lng < -12) return "u";
  if (kind === "f" && A > 24 && metres > (A > 36 ? 950 : 2000)) return "b";
  if (kind === "p" && europe) return metres > 950 ? "b" : "f";
  return kind;
}
function groundKind(points, sea, metres, lat, lng) {
  const A = Math.abs(lat);
  if (sea) return "s";
  if (inside(lakes, lat, lng)) return "l";
  let r = 0, g = 0, b = 0;
  for (const v of points) { const c = look(ground, v); r += c[0]; g += c[1]; b += c[2]; }
  r /= points.length * 255; g /= points.length * 255; b /= points.length * 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), sat = max ? (max - min) / max : 0;
  const hue = max === min ? 0 : max === r ? 60 * ((g - b) / (max - min)) : max === g ? 60 * (2 + (b - r) / (max - min)) : 60 * (4 + (r - g) / (max - min));
  if (max > 0.72 && sat < 0.16) return "i";
  if (max >= 0.58) return hue < 34 || max > 0.64 ? "d" : A > 35 && lng < 45 && lng > -12 ? "m" : "d";
  if (max >= 0.4) {
    if (A > 58) return "u";
    if (A > 34 && A < 46 && lng > -12 && lng < 45) return "m";
    if (hue > 50) return A < 25 ? "a" : "p";
    return A < 19 && metres < 2200 ? "a" : "r";
  }
  if (max >= 0.24 && hue < 62) {
    if (A > 60) return "u";
    if (A < 24.5) return metres > 3300 ? "r" : "a";
    return A > 34 && A < 44 && lng > -12 && lng < 45 ? "m" : "p";
  }
  if (A < 24) return hue < 62 ? "a" : "t";
  if (A > 57 && hue > 60) return "b";
  if (A > 60) return "u";
  return hue < 55 ? "p" : "f";
}
const smoothBiomes = (list) => {
  // Two passes: a strip shorter than a second takes the colour of its longer neighbour; water keeps its true width.
  for (let pass = 0; pass < 3; pass++) {
    const runs = [];
    list.forEach((b, i) => { const last = runs[runs.length - 1]; if (last && last.b === b) last.to = i + 1; else runs.push({ b, from: i, to: i + 1 }); });
    runs.forEach((run, i) => {
      if (run.b === "s" || run.b === "l" || run.to - run.from >= RATE * 0.9) return;
      const near = [runs[i - 1], runs[i + 1]].filter((r) => r && r.b !== "s" && r.b !== "l").sort((a, b) => b.to - b.from - (a.to - a.from))[0];
      if (near) { for (let k = run.from; k < run.to; k++) list[k] = near.b; run.b = near.b; }
    });
  }
  return list;
};

// ---------- time
const known = new Map(info.map((c) => [c.cca3, c]));
const vertices = new Map();
for (const ring of rings) { if (!vertices.has(ring.owner)) vertices.set(ring.owner, []); const list = vertices.get(ring.owner); ring.outer.forEach(([lng, lat], i) => { if (i % 3 === 0) list.push(vec([lat, lng])); }); }
const cities = Object.entries(read("src/data/country-cities.json").countries).flatMap(([code, list]) => list.map((c) => ({ v: vec([c.la, c.lo]), size: c.p > 4e6 ? 3 : c.p > 1.2e6 ? 2 : c.p > 2.5e5 ? 1 : 0, code })));

function build(route) {
  const { line, owners, legs } = trace(route);
  // The sea is wide and empty: long crossings are shortened, high mountains get a little more time.
  const weight = new Float64Array(line.length);
  for (let i = 0; i < line.length; ) {
    let j = i;
    while (j < line.length && (owners[j] === null) === (owners[i] === null)) j++;
    const length = (j - i) * STEP_KM, factor = owners[i] === null && length > 500 ? (500 * (1 + Math.log(length / 500))) / length : 1;
    for (let k = i; k < j; k++) weight[k] = factor * (owners[k] !== null && height(line[k]) > 2400 ? 1.35 : 1);
    i = j;
  }
  const time = new Float64Array(line.length);
  let t = 0;
  legs.forEach((leg, index) => {
    let effort = 0;
    for (let i = leg.from; i < leg.to; i++) effort += weight[i] * STEP_KM;
    const share = Math.min(1, Math.max(0, (Math.sqrt(effort) - 11) / 31)), seconds = Math.max(index === 0 ? 9 : 0, LEG_MIN + (LEG_MAX - LEG_MIN) * share);
    // A small island still gets a moment of its own between two stretches of sea.
    let land = 0;
    for (let i = leg.from; i < leg.to; i++) if (owners[i] === leg.owner) land += weight[i] * STEP_KM;
    const least = Math.min(2.6, seconds * 0.34);
    if (land > 0 && (seconds * land) / effort < least) {
      const f = (least * (effort - land)) / ((seconds - least) * land);
      for (let i = leg.from; i < leg.to; i++) if (owners[i] === leg.owner) weight[i] *= f;
      effort += land * (f - 1);
    }
    let done = 0;
    leg.t = t;
    for (let i = leg.from; i < leg.to; i++) { time[i] = t + (seconds * done) / effort; done += weight[i] * STEP_KM; }
    t += seconds;
  });
  time[line.length - 1] = t;
  const total = t;
  /** Position on the line in steps for a time, also a little before the start and after the end. */
  const pace = (end) => { const a = end ? line.length - 1 - Math.min(20, line.length >> 2) : 0, b = end ? line.length - 1 : Math.min(20, line.length >> 2); return Math.min(14, (b - a) / (time[b] - time[a])); };
  const [first, last] = [pace(false), pace(true)];
  let cursor = 0;
  const step = (at) => {
    if (at <= 0) return at * first;
    if (at >= total) return line.length - 1 + (at - total) * last;
    while (cursor > 0 && time[cursor] > at) cursor--;
    while (cursor < line.length - 2 && time[cursor + 1] <= at) cursor++;
    return cursor + (at - time[cursor]) / (time[cursor + 1] - time[cursor] || 1);
  };
  const heading = (i) => { const a = Math.max(0, Math.min(line.length - 2, Math.round(i))); return unit(cross(cross(line[a], line[a + 1]), line[a])); };
  const point = (s) => {
    if (s < 0) return along(line[0], heading(0), s * STEP_KM);
    if (s > line.length - 1) { const end = line[line.length - 1], back = heading(line.length - 2); return along(end, unit(back.map((x, k) => x - end[k] * dot(back, end))), (s - line.length + 1) * STEP_KM); }
    return line[Math.min(line.length - 1, Math.round(s))];
  };
  const owner = (s) => { if (s >= 0 && s <= line.length - 1) return owners[Math.round(s)]; const [lat, lng] = place(point(s)); return inside(rings, lat, lng)?.owner ?? null; };
  const sideAt = (s) => { const v = point(s); return unit(cross(v, heading(Math.max(0, Math.min(line.length - 2, s))))); };

  // Ground: the upper part of the heights under each sample, so that summits stay summits.
  const count = Math.round((PRE + total + POST) * RATE) + 1, main = new Int16Array(count), kinds = [];
  for (let j = 0; j < count; j++) {
    const at = j / RATE - PRE, a = step(at - 0.5 / RATE), b = step(at + 0.5 / RATE), mid = (a + b) / 2, samples = [], points = [];
    let water = 0, all = 0;
    for (let s = a; s <= b || !all; s += Math.max(1, (b - a) / 24)) {
      const v = point(s), sea = owner(s) === null, side = sideAt(s);
      points.push(v); all++; if (sea) water++;
      if (sea) samples.push(Math.min(-6, height(v)));
      else samples.push(Math.max(1, 0.45 * Math.max(...[-6, -3, 0, 3, 6].map((d) => height(along(v, side, d)))) + 0.55 * height(v)));
    }
    const sea = water > all / 2, list = samples.filter((h) => (sea ? h < 0 : h > 0)).sort((x, y) => x - y);
    main[j] = Math.round(sea ? list[list.length >> 1] ?? -20 : list[Math.min(list.length - 1, Math.floor(list.length * 0.8))] ?? 2);
    kinds.push(biome(points, sea, main[j]));
    void mid;
  }
  smoothBiomes(kinds);

  const ridges = RIDGE_BANDS.map((band, r) => {
    const rate = RIDGE_RATES[r], out = new Int16Array(Math.round((PRE + total + POST) * rate) + 1);
    for (let j = 0; j < out.length; j++) {
      const at = j / rate - PRE, a = step(at - 0.5 / rate), b = step(at + 0.5 / rate);
      let best = -500;
      for (let s = a, first = true; first || s <= b; s += Math.max(3, (b - a) / 8), first = false) { const v = point(s), side = sideAt(s); for (const d of band) best = Math.max(best, height(along(v, side, d))); }
      out[j] = Math.round(best);
    }
    return out;
  });

  const half = Math.round((PRE + total + POST) * 2) + 1, path = [], kms = new Uint16Array(half);
  let glow = "";
  for (let j = 0; j < half; j++) {
    const at = j / 2 - PRE, s = step(at), v = point(s), [lat, lng] = place(v), side = sideAt(s);
    path.push([Math.round(lng * 10) / 10, Math.round(lat * 10) / 10]);
    kms[j] = Math.round(Math.max(0, Math.min(line.length - 1, s)) * STEP_KM);
    let light = 0;
    for (const d of [-40, -20, 0, 20, 40]) light = Math.max(light, look(lights, along(v, side, d))[0]);
    glow += Math.min(9, Math.round(Math.log2(1 + light)));
  }

  // Everything that lies beside the route appears where the route comes closest to it.
  const nearest = (v, limit) => { let best = limit, index = -1; const near = Math.cos(limit / EARTH); for (let i = 0; i < line.length; i += 2) { const d = dot(line[i], v); if (d > near) { const k = Math.acos(Math.min(1, d)) * EARTH; if (k < best) { best = k; index = i; } } } return index < 0 ? null : { t: time[index], off: best }; };
  const places = PLACES.map((p) => ({ p, hit: nearest(p.v, p.wide ? 260 : 78) })).filter((x) => x.hit && x.hit.t > 0.4 && x.hit.t <= total).sort((a, b) => a.hit.t - b.hit.t)
    .map(({ p, hit }) => ({ t: Math.round(hit.t * 100) / 100, kind: p.kind, ...p.name, ...(p.art ? { art: p.art } : {}) }));
  const towns = [];
  for (const { c, hit } of cities.map((c) => ({ c, hit: nearest(c.v, 45) })).filter((x) => x.hit).sort((a, b) => b.c.size - a.c.size)) if (!towns.some(([at]) => Math.abs(at - hit.t) < 0.55)) towns.push([Math.round(hit.t * 100) / 100, c.size]);
  towns.sort((a, b) => a[0] - b[0]);

  const gates = legs.map((leg, i) => {
    const out = { c: leg.owner, t: Math.round(leg.t * 100) / 100, km: Math.round(leg.from * STEP_KM) };
    if (!i) return out;
    // Decoys: the countries closest to this border, but none the route touches here or would reach by flying straight on.
    const at = line[leg.from], look = heading(Math.max(0, leg.from - 20)), before = legs[i - 1], banned = new Set([leg.owner, before.owner, ...before.skip, ...leg.skip]);
    for (const start of [0, 60, 160]) for (let d = -start; d < 700; d += 6) {
      const [lat, lng] = place(along(line[Math.max(before.from, leg.from - Math.round(start / STEP_KM))], heading(Math.max(before.from, leg.from - Math.round(start / STEP_KM))), d + start)), who = inside(rings, lat, lng)?.owner;
      if (who === leg.owner) break;
      if (who) banned.add(who);
    }
    for (const near of [legs[i + 1]]) if (near && near.from - leg.from < 40) banned.add(near.owner);
    const side = cross(at, look);
    out.d = [...vertices].filter(([code]) => known.get(code)?.independent && !banned.has(code)).map(([code, list]) => {
      let best = -1, close = null;
      for (const v of list) { const d = dot(v, at); if (d > best) { best = d; close = v; } }
      const [lat, lng] = known.get(code).latlng, centre = vec([lat, lng]);
      const turn = Math.round(Math.atan2(dot(centre, side), dot(centre, look)) / rad);
      return { code, km: Math.round(Math.acos(Math.min(1, best)) * EARTH), turn, close };
    }).sort((a, b) => a.km - b.km).slice(0, 9).map(({ code, km, turn }) => [code, km, turn]);
    return out;
  });

  const b64 = (array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString("base64");
  const name = ([en, de]) => (en === de ? { en } : { en, de });
  return {
    file: { id: route.id, from: name(route.from), to: name(route.to), km: Math.round((line.length - 1) * STEP_KM), total: Math.round(total * 100) / 100, legs: gates, places, towns, path, glow, biomes: kinds.join(""), main: b64(main), ridges: ridges.map(b64), kms: b64(kms) },
    entry: { id: route.id, from: name(route.from), to: name(route.to), km: Math.round((line.length - 1) * STEP_KM), seconds: Math.round(total), legs: legs.map((leg) => leg.owner), ...(route.tour ? { tour: true } : {}) },
    legs, main, kinds,
  };
}

const OUT = new URL("public/balloon/", root).pathname, only = process.argv[3];
mkdirSync(OUT, { recursive: true });
if (!only) for (const file of readdirSync(OUT)) if (file.endsWith(".json")) unlinkSync(OUT + file);
const index = [];
for (const route of all) {
  if (only && !route.id.startsWith(only)) continue;
  const { file, entry, legs, main } = build(route), text = JSON.stringify(file);
  writeFileSync(`${OUT}${route.id}.json`, text);
  index.push(entry);
  console.log(`${route.id}: ${legs.length - 1} gates, ${entry.seconds} s, ${(text.length / 1024).toFixed(1)} KB, highest ${Math.max(...main)} m, ${file.places.length} places, legs ${legs.map((l, i) => `${l.owner} ${((legs[i + 1]?.t ?? file.total) - l.t).toFixed(1)}`).join(" ")}`);
}
// Coastlines for the small globe: a few hundred points are enough at its size.
if (!only) {
  const world = read("public/geo/countries-110m.json");
  const off = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], f = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - f * dx, p[1] - a[1] - f * dy); };
  const thin = (line, limit) => { if (line.length < 3) return line; let far = 0, at = 0; for (let i = 1; i < line.length - 1; i++) { const d = off(line[i], line[0], line.at(-1)); if (d > far) { far = d; at = i; } } return far <= limit ? [line[0], line.at(-1)] : [...thin(line.slice(0, at + 1), limit).slice(0, -1), ...thin(line.slice(at), limit)]; };
  const size = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + (x * b - a * y) * Math.cos((y * Math.PI) / 180); }, 0) / 2);
  const land = union(world, world.objects.countries.geometries).coordinates.map(([ring]) => ring).filter((ring) => size(ring) > 5).map((ring) => { const half = ring.length >> 1; return [...thin(ring.slice(0, half + 1), 0.7), ...thin(ring.slice(half), 0.7).slice(1, -1)].flatMap(([lng, lat]) => [Math.round(lng), Math.round(lat)]); });
  writeFileSync(`${OUT}land.json`, JSON.stringify(land));
  console.log(`land: ${land.length} coasts, ${land.reduce((n, ring) => n + ring.length / 2, 0)} points, ${(JSON.stringify(land).length / 1024).toFixed(1)} KB`);
}
if (missing.size) console.log(`missing tiles: ${[...missing].join(" ")}`);
const version = createHash("sha1");
for (const file of readdirSync(OUT).sort()) version.update(readFileSync(OUT + file));
if (!only) writeFileSync(new URL("src/games/balloon-voyage/route-index.ts", root), `// Written by scripts/build-balloon-routes.mjs. Do not edit by hand.
export interface RouteEntry { id: string; from: { en: string; de?: string }; to: { en: string; de?: string }; km: number; seconds: number; /** Countries in the order of the flight (cca3). */ legs: string[]; tour?: boolean }

/** Part of the address of every data file, so that no cache hands out an old route. */
export const DATA_VERSION = "${version.digest("hex").slice(0, 8)}";

export const ROUTE_INDEX: RouteEntry[] = [
${index.map((entry) => `  ${JSON.stringify(entry)},`).join("\n")}
];
`);

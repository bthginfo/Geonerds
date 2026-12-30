/** The stations of the game and the railway lines between them. */

export type StationId =
  | "harbin" | "changchun" | "shenyang" | "dalian"
  | "beijing" | "tianjin" | "shijiazhuang" | "taiyuan" | "hohhot" | "jinan" | "qingdao" | "zhengzhou"
  | "xian" | "lanzhou" | "xining" | "yinchuan" | "urumqi" | "lhasa"
  | "nanjing" | "shanghai" | "hangzhou" | "hefei" | "wuhan" | "nanchang" | "changsha"
  | "fuzhou" | "xiamen" | "guangzhou" | "shenzhen" | "hongkong" | "haikou" | "nanning"
  | "guiyang" | "kunming" | "chengdu" | "chongqing";

export interface Station {
  id: StationId;
  name: { en: string; de: string };
  /** Latitude and longitude. */
  at: readonly [number, number];
  /** One of the big junctions, whose name medium shows from the start. */
  junction?: true;
}

export const STATIONS: readonly Station[] = [
  { id: "harbin", name: { en: "Harbin", de: "Harbin" }, at: [45.752, 126.648] },
  { id: "changchun", name: { en: "Changchun", de: "Changchun" }, at: [43.867, 125.338] },
  { id: "shenyang", name: { en: "Shenyang", de: "Shenyang" }, at: [41.807, 123.448], junction: true },
  { id: "dalian", name: { en: "Dalian", de: "Dalian" }, at: [38.92, 121.63] },
  { id: "beijing", name: { en: "Beijing", de: "Peking" }, at: [39.931, 116.386], junction: true },
  { id: "tianjin", name: { en: "Tianjin", de: "Tianjin" }, at: [39.132, 117.198] },
  { id: "shijiazhuang", name: { en: "Shijiazhuang", de: "Shijiazhuang" }, at: [38.042, 114.51] },
  { id: "taiyuan", name: { en: "Taiyuan", de: "Taiyuan" }, at: [37.877, 112.543] },
  { id: "hohhot", name: { en: "Hohhot", de: "Hohhot" }, at: [40.842, 111.749] },
  { id: "jinan", name: { en: "Jinan", de: "Jinan" }, at: [36.677, 116.993] },
  { id: "qingdao", name: { en: "Qingdao", de: "Qingdao" }, at: [36.09, 120.33] },
  { id: "zhengzhou", name: { en: "Zhengzhou", de: "Zhengzhou" }, at: [34.757, 113.663], junction: true },
  { id: "xian", name: { en: "Xi’an", de: "Xi’an" }, at: [34.277, 108.893], junction: true },
  { id: "lanzhou", name: { en: "Lanzhou", de: "Lanzhou" }, at: [36.058, 103.79] },
  { id: "xining", name: { en: "Xining", de: "Xining" }, at: [36.622, 101.768] },
  { id: "yinchuan", name: { en: "Yinchuan", de: "Yinchuan" }, at: [38.47, 106.271] },
  { id: "urumqi", name: { en: "Ürümqi", de: "Ürümqi" }, at: [43.807, 87.573] },
  { id: "lhasa", name: { en: "Lhasa", de: "Lhasa" }, at: [29.645, 91.1] },
  { id: "nanjing", name: { en: "Nanjing", de: "Nanjing" }, at: [32.052, 118.778] },
  { id: "shanghai", name: { en: "Shanghai", de: "Shanghai" }, at: [31.218, 121.435], junction: true },
  { id: "hangzhou", name: { en: "Hangzhou", de: "Hangzhou" }, at: [30.252, 120.168] },
  { id: "hefei", name: { en: "Hefei", de: "Hefei" }, at: [31.82, 117.23] },
  { id: "wuhan", name: { en: "Wuhan", de: "Wuhan" }, at: [30.582, 114.268], junction: true },
  { id: "nanchang", name: { en: "Nanchang", de: "Nanchang" }, at: [28.682, 115.878] },
  { id: "changsha", name: { en: "Changsha", de: "Changsha" }, at: [28.202, 112.968] },
  { id: "fuzhou", name: { en: "Fuzhou", de: "Fuzhou" }, at: [26.082, 119.298] },
  { id: "xiamen", name: { en: "Xiamen", de: "Xiamen" }, at: [24.48, 118.09] },
  { id: "guangzhou", name: { en: "Guangzhou", de: "Guangzhou" }, at: [23.147, 113.323], junction: true },
  { id: "shenzhen", name: { en: "Shenzhen", de: "Shenzhen" }, at: [22.554, 114.12] },
  { id: "hongkong", name: { en: "Hong Kong", de: "Hongkong" }, at: [22.303, 114.17] },
  { id: "haikou", name: { en: "Haikou", de: "Haikou" }, at: [20.03, 110.32] },
  { id: "nanning", name: { en: "Nanning", de: "Nanning" }, at: [22.822, 108.318] },
  { id: "guiyang", name: { en: "Guiyang", de: "Guiyang" }, at: [26.582, 106.718] },
  { id: "kunming", name: { en: "Kunming", de: "Kunming" }, at: [25.072, 102.678] },
  { id: "chengdu", name: { en: "Chengdu", de: "Chengdu" }, at: [30.672, 104.068], junction: true },
  { id: "chongqing", name: { en: "Chongqing", de: "Chongqing" }, at: [29.567, 106.593] },
];

/** A railway line and its travel time in half hours. */
export type Line = readonly [a: StationId, b: StationId, halves: number];

/**
 * Travel times are the fastest direct trains of the timetable for 31 December
 * 2026, rounded to the nearest half hour and never less than half an hour.
 */
export const LINES: readonly Line[] = [
  // North-east
  ["harbin", "changchun", 2], ["changchun", "shenyang", 2], ["shenyang", "dalian", 3], ["shenyang", "beijing", 5], ["shenyang", "tianjin", 7],
  // North
  ["beijing", "tianjin", 1], ["beijing", "hohhot", 4], ["beijing", "shijiazhuang", 2], ["tianjin", "jinan", 2],
  ["shijiazhuang", "taiyuan", 3], ["shijiazhuang", "zhengzhou", 3], ["shijiazhuang", "jinan", 3],
  ["taiyuan", "hohhot", 6], ["taiyuan", "xian", 5], ["taiyuan", "zhengzhou", 5],
  ["jinan", "qingdao", 3], ["jinan", "zhengzhou", 3], ["jinan", "nanjing", 4],
  // Centre
  ["zhengzhou", "xian", 4], ["zhengzhou", "wuhan", 3], ["zhengzhou", "hefei", 4], ["zhengzhou", "chongqing", 9],
  ["wuhan", "hefei", 3], ["wuhan", "changsha", 2], ["wuhan", "nanchang", 4], ["wuhan", "chongqing", 9], ["nanchang", "changsha", 2],
  // North-west
  ["xian", "lanzhou", 5], ["xian", "yinchuan", 6], ["xian", "chengdu", 6], ["hohhot", "yinchuan", 7], ["yinchuan", "lanzhou", 6],
  ["lanzhou", "xining", 2], ["lanzhou", "chengdu", 14], ["xining", "urumqi", 20], ["xining", "lhasa", 39],
  // East
  ["nanjing", "hefei", 2], ["nanjing", "shanghai", 2], ["nanjing", "hangzhou", 2], ["shanghai", "hangzhou", 2],
  ["hangzhou", "nanchang", 4], ["hangzhou", "fuzhou", 6], ["nanchang", "fuzhou", 5], ["fuzhou", "xiamen", 2],
  // South
  ["xiamen", "shenzhen", 5], ["nanchang", "shenzhen", 7], ["changsha", "guangzhou", 4], ["guangzhou", "shenzhen", 1], ["shenzhen", "hongkong", 1],
  ["guangzhou", "nanning", 6], ["guangzhou", "guiyang", 7],
  /* By ship: the carriages are rolled onto a ferry. */ ["guangzhou", "haikou", 23],
  // South-west
  ["changsha", "guiyang", 6], ["nanning", "guiyang", 4], ["nanning", "kunming", 8], ["guiyang", "kunming", 5],
  ["guiyang", "chongqing", 4], ["guiyang", "chengdu", 6], ["chengdu", "chongqing", 2],
];

const BY_ID = new Map(STATIONS.map((station) => [station.id, station]));
export const stationOf = (id: StationId): Station => BY_ID.get(id)!;

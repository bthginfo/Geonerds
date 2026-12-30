/** A window on the world: its middle and the kilometres that have to be visible. */
export interface Region {
  id: RegionId;
  /** [lng, lat] */
  at: [number, number];
  wide: number;
  tall: number;
}

/** Middle and size are chosen by hand: neighbours enough to think about, and no country in play smaller than a fingertip where that can be helped. */
const WINDOWS = {
  "west-africa": [-2, 13.5, 3500, 2600],
  senegal: [-13.5, 13.5, 1700, 1400],
  "central-africa": [20, 0, 3000, 3000],
  "equatorial-africa": [18, 9, 3000, 3500],
  "southern-africa": [25.5, -21, 2700, 3000],
  "east-africa": [37, 3, 2900, 3600],
  "north-africa": [10, 30, 4200, 2500],
  nile: [31, 20, 2900, 3000],
  "upper-nile": [30, 14, 3700, 3400],
  arabia: [47, 24, 3000, 2700],
  levant: [40, 32.5, 2000, 1700],
  "east-mediterranean": [34, 30, 2500, 2200],
  "middle-east": [50, 31, 3300, 2700],
  anatolia: [36, 40, 2500, 1800],
  caucasus: [44, 41, 1900, 1500],
  "central-asia": [66, 41, 3200, 2600],
  "south-asia": [79, 21, 3500, 3300],
  indochina: [102, 17, 2700, 2900],
  "south-east-asia": [113, 3, 4700, 3600],
  "east-asia": [115, 35, 5200, 4300],
  korea: [126, 35.5, 3300, 2800],
  oceania: [147, -22, 6000, 4800],
  pacific: [178, -11, 4300, 3400],
  aegean: [22, 39.5, 1500, 1400],
  balkans: [19.5, 44, 1700, 1300],
  italy: [12.5, 43, 1700, 1700],
  "central-europe": [11.5, 49, 1900, 1700],
  "west-europe": [-1, 47, 2300, 2500],
  "british-isles": [-2, 54, 2000, 1900],
  baltic: [22, 58, 1900, 1800],
  nordic: [7, 63, 3300, 2700],
  soviet: [58, 52, 5600, 4000],
  "north-atlantic": [-40, 50, 7000, 4800],
  "north-america": [-84, 35, 4600, 3800],
  mexico: [-97, 23, 3600, 2700],
  "central-america": [-86, 14, 2100, 1700],
  caribbean: [-73, 18, 2300, 1500],
  andes: [-69, -3, 3300, 3600],
  "la-plata": [-61, -27, 3200, 3400],
} satisfies Record<string, [number, number, number, number]>;

export type RegionId = keyof typeof WINDOWS;

export const REGIONS = Object.fromEntries(
  Object.entries(WINDOWS).map(([id, [lng, lat, wide, tall]]) => [id, { id, at: [lng, lat], wide, tall }]),
) as Record<RegionId, Region>;

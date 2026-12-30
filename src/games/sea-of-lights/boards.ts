/**
 * The boards: countries that hang together, and the piece of the earth that is always in the picture.
 *
 * Left out on purpose are all countries of which a border is disputed in a way that shows on a map (among them Israel,
 * Palestine, Syria, Morocco, Egypt, Sudan, Serbia, Ukraine, Russia, India, Pakistan, China, Guyana), pairs whose common
 * border cannot be seen (Zambia and Botswana, Angola and the Republic of the Congo) and Malawi together with Tanzania.
 * They are plain land without a line or a lamp. build-map.mjs reads this file, so it has no imports.
 */
/** Corners of the world that take turns in a run. */
export type Part = "europe" | "north-west-africa" | "south-africa" | "asia" | "central-america" | "south-america";

export interface Board {
  id: string;
  part: Part;
  codes: readonly string[];
  /** West, south, east, north: visible on every screen. */
  frame: readonly [number, number, number, number];
}

const boards = (part: Part, list: readonly (readonly [id: string, codes: string, ...frame: Board["frame"]])[]): Board[] => list.map(([id, codes, ...frame]) => ({ id, part, codes: codes.split(" "), frame }));

export const BOARDS: readonly Board[] = [
  ...boards("europe", [
    ["benelux", "NLD BEL LUX DEU FRA", 2.7, 48.7, 8.9, 53.6],
    ["southwest", "PRT ESP FRA ITA CHE", -9.6, 38, 12.2, 49.4],
    ["baltic", "EST LVA LTU BLR POL", 17.5, 50.8, 31, 59.7],
    ["alps", "CHE AUT SVN ITA FRA DEU", 4, 43.6, 16.8, 49.8],
    ["czechia", "CZE DEU POL SVK AUT HUN", 9, 46, 23, 53.2],
    ["slovenia", "SVN ITA AUT HUN HRV BIH", 10.4, 42.6, 20.6, 48.8],
    ["balkans", "BGR GRC ALB MKD TUR ROU", 19.2, 38.2, 29.6, 46.2],
    ["france", "FRA BEL LUX DEU CHE ITA ESP", -4.5, 41.2, 11.5, 51.4],
    ["austria", "AUT DEU CZE SVK HUN SVN ITA CHE", 7, 44.6, 20.6, 51.4],
    ["amber", "POL CZE SVK AUT HUN SVN HRV ROU", 12, 44, 26.5, 54.6],
    ["germany", "DEU DNK NLD BEL LUX FRA CHE AUT CZE POL", 2.2, 45.8, 19, 56.6],
    ["delta", "EST LVA LTU BLR POL DEU CZE SVK AUT HUN ROU", 9, 45, 30, 59.6],
    ["heart", "DEU FRA BEL NLD DNK POL CZE SVK AUT CHE SVN HRV HUN", 2.5, 44.6, 22.5, 56.5],
    ["tallinn", "BEL NLD DEU DNK CHE AUT CZE SVK HUN POL LTU LVA EST BLR", 2.6, 46, 30, 59.8],
  ]),
  ...boards("north-west-africa", [
    ["benin", "BEN TGO GHA BFA NER NGA", -3.4, 4.8, 8.4, 15.4],
    ["guinea", "GIN SEN GNB SLE LBR CIV MLI", -16.8, 4.6, -4.2, 15.6],
    ["burkina", "BFA MLI NER BEN TGO GHA CIV", -8.4, 4.8, 6, 16.8],
    ["sahara", "DZA MRT MLI NER TCD LBY TUN", -11, 13, 22, 36.8],
    ["mali", "MLI DZA NER BFA CIV GIN SEN MRT", -16.4, 5.5, 9, 26.5],
    ["niger", "NER NGA TCD LBY DZA MLI BFA BEN", -3.5, 7, 21, 28.5],
    ["westafrica", "GIN MRT SEN GNB SLE LBR CIV MLI BFA GHA", -17.2, 4.5, 0.8, 17.8],
    ["sahel", "MLI DZA TUN LBY NER MRT TCD SEN BFA GIN", -16.8, 8, 23, 37.2],
    ["dakar", "CIV MRT SEN GNB GIN SLE LBR MLI BFA GHA TGO BEN", -17, 4.5, 3.8, 17.6],
  ]),
  ...boards("south-africa", [
    ["greatlakes", "UGA RWA BDI TZA KEN COD", 26.6, -6.2, 37.4, 3.2],
    ["southafrica", "ZAF LSO SWZ MOZ ZWE BWA", 21.5, -33.5, 35.5, -17],
    ["congobasin", "COG CMR GNQ GAB CAF COD", 8.6, -5, 22, 9],
    ["southeastafrica", "MOZ ZMB MWI ZWE ZAF SWZ LSO", 24.5, -31.5, 39, -10],
    ["cameroon", "CMR NGA TCD CAF COG GAB GNQ COD", 5, -4.5, 23, 14.6],
    ["zambezi", "COD AGO ZMB TZA UGA KEN CAF MOZ ZWE", 13, -21, 40, 8.5],
    ["cape", "ZMB AGO COD ZWE MOZ MWI ZAF SWZ LSO", 12, -34.4, 40.5, -3.5],
  ]),
  ...boards("asia", [
    ["centralasia", "UZB KAZ TKM KGZ TJK", 53, 35.6, 79, 50],
    ["arabia", "SAU YEM OMN ARE QAT KWT", 41.5, 12.6, 59.6, 30.6],
    ["mekong", "THA MMR LAO VNM KHM MYS", 94.6, 2.4, 108.6, 22.4],
    ["silkroad", "UZB KAZ TKM KGZ TJK AFG IRN", 51, 30.5, 78, 48],
    ["pamir", "IRN TUR IRQ TKM AFG UZB TJK", 39, 28.5, 72, 42],
    ["saudi", "SAU YEM OMN ARE QAT KWT JOR IRQ", 36.3, 13.2, 58.5, 33.2],
    ["borneo", "THA MMR LAO VNM KHM MYS BRN IDN", 93.5, -8.6, 118.8, 22.6],
    ["tianshan", "UZB TUR IRQ IRN TKM AFG TJK KGZ KAZ", 39, 28.5, 79.5, 49],
  ]),
  ...boards("central-america", [
    ["centralamerica", "HND GTM SLV NIC CRI PAN", -92.3, 7.2, -78.5, 17.6],
    ["panamericana", "HND MEX GTM SLV NIC CRI PAN COL", -94, 6, -76, 18],
  ]),
  ...boards("south-america", [
    ["laplata", "ARG URY PRY BRA BOL", -67, -37, -48.5, -15.5],
    ["colombia", "COL PAN VEN ECU PER BRA", -81.5, -12, -61.5, 11.5],
    ["peru", "PER ECU COL BRA BOL CHL", -81, -21.5, -60.5, 4],
    ["bolivia", "BOL PER BRA PRY ARG CHL", -76.5, -30.5, -51, -7.5],
    ["argentina", "ARG CHL BOL PRY BRA URY", -74, -39, -49.5, -16],
    ["andes", "PER VEN COL ECU BOL CHL ARG", -81, -31, -60.5, 11.5],
    ["spanish", "PER VEN COL ECU BOL CHL ARG PRY URY", -81.5, -39, -52, 11.8],
    ["southamerica", "BRA COL VEN ECU PER BOL PRY CHL ARG URY", -81.5, -40, -44, 11.5],
  ]),
];

/** Names the question for the result screen (which colours the countries in it), practice and repeats. */
export const boardKey = (item: Board) => [...item.codes].sort().join("-");

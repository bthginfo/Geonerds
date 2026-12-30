import type { Code } from "./pages";

/** Six printing colours for every country of the world; no two neighbours share one, on land or across a narrow sea. */
const TINTS = [
  "ALB AUS AUT BFA BHR BRN CHN COD CPV CUB EGY EST FRA GNQ Greenland HND HRV JOR KHM LKA MDA MOZ MRT NLD PER PLW SMR SOM SWE TCD TKM TON TTO TUR URY",
  "AFG ARM BGR BHS BIH BRA BRB CHE CHL CMR CYP CZE ECU FJI GBR GRD GTM KIR KWT LAO OMN RUS SDN SEN STP SWZ TGO TUN TWN TZA VAT WSM ZWE",
  "BTN CAF CIV COL COM ESP ETH GAB GEO GRC HTI HUN IRN ISL JPN KAZ LIE MHL MLT MNE MWI MYS PNG POL PRK RWA SAU SLV SYC TUV VCT VUT W.|Sahara",
  "ARE ARG BDI BGD BLR COG DEU ERI GHA GIN IRQ ISR JAM KGZ KNA Kosovo LCA LSO MCO MDG MEX MUS NAM New|Caledonia NER NOR NPL PAK PAN PHL ROU SSD TLS VEN",
  "BEL BLZ BOL CAN CRI DMA DNK DZA FSM GMB GNB GUY IDN IND ITA KOR LBR LTU MKD MNG NGA NZL Puerto|Rico PRT PSE QAT SVK SYR THA UGA UZB YEM ZAF ZMB",
  "AGO AND ATG AZE BEN BWA DJI DOM FIN Falkland|Is. IRL KEN LBN LBY LUX LVA MAR MDV MLI MMR NIC NRU PRY SGP SLB SLE SRB SUR SVN TJK UKR USA VNM",
];

const BY_CODE = new Map(TINTS.flatMap((codes, tint) => codes.split(" ").map((code) => [code.replace("|", " "), tint] as const)));

/** Number of the colour, or null for land that is left the colour of the paper. */
export const tintOf = (code: Code): number | null => BY_CODE.get(code) ?? null;

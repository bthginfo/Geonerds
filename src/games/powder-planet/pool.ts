import { getCountryByCca3 } from "@/data/countries";
import type { Country, Difficulty } from "@/lib/types";

/** Which countries each level calls. Tuvalu is missing in the map file, so nobody could hit it. */
const list = (codes: string) => codes.trim().split(/\s+/);

export const POOLS: Record<Difficulty, readonly string[]> = {
  // Large and known to most people.
  easy: list(`
    RUS CHN IND KAZ MNG IRN SAU IRQ TUR PAK THA VNM IDN JPN AUS NZL
    CAN USA MEX BRA ARG CHL PER COL VEN
    DZA EGY LBY MAR SDN ETH KEN TZA NGA COD ZAF MDG
    FRA DEU ESP ITA GBR POL UKR SWE NOR FIN`),
  // The middle in size and fame.
  medium: list(`
    AFG UZB MMR PHL MYS KHM KOR PRK NPL BGD LKA YEM OMN ARE SYR JOR PNG
    BOL PRY ECU URY CUB PAN
    TUN NER TCD MLI SEN GHA CIV CMR AGO ZMB MOZ ZWE BWA NAM SOM UGA
    PRT CHE AUT NLD BEL DNK CZE HUN ROU BGR GRC SRB HRV BLR LTU LVA EST IRL ISL`),
  // Small or seldom in the news.
  hard: list(`
    TKM KGZ TJK AZE GEO ARM LBN ISR PSE KWT BHR QAT BTN LAO TWN BRN SGP MDV TLS
    GTM BLZ HND SLV NIC CRI JAM HTI DOM BHS BRB TTO LCA DMA GRD VCT ATG KNA GUY SUR
    MRT GMB GNB GIN SLE LBR BFA TGO BEN GAB COG GNQ STP CAF SSD ERI DJI RWA BDI MWI LSO SWZ COM MUS SYC CPV
    SVK SVN BIH MNE MKD ALB MDA CYP MLT LUX LIE AND MCO SMR VAT
    FJI SLB VUT WSM TON KIR FSM PLW MHL NRU`),
};

export type Continent = "africa" | "asia" | "europe" | "northAmerica" | "southAmerica" | "oceania";

const REGIONS: Record<string, Continent> = { Africa: "africa", Asia: "asia", Europe: "europe", Oceania: "oceania" };

export function continentOf(country: Country): Continent {
  return REGIONS[country.region] ?? (country.subregion === "South America" ? "southAmerica" : "northAmerica");
}

/** Countries with a large part on a second continent. */
const SECOND: Record<string, Continent> = { RUS: "asia", TUR: "europe" };

export function continentsOf(code: string): Continent[] {
  const country = getCountryByCca3(code);
  return country ? [continentOf(country), ...(SECOND[code] ? [SECOND[code]] : [])] : [];
}

/** So small that on the whole globe they are a dot. */
export const TINY: ReadonlySet<string> = new Set(list("BHR SGP MDV BRB LCA DMA GRD VCT ATG KNA STP COM MUS SYC CPV MLT LIE AND MCO SMR VAT WSM TON KIR FSM PLW MHL NRU"));

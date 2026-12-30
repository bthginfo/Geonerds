/** Longitude and latitude. */
export type Spot = readonly [number, number];
/** Three-letter code of a country, or the name in the map data for land without an entry of its own. */
export type Code = string;
export type Side = "n" | "s" | "w" | "e";
export type LineId = "equator" | "cancer" | "capricorn" | "circle";

/**
 * The sixteen pages of the atlas. Where every name, star, flag and compass stands is in
 * places.json, worked out once so that nothing collides in either language on any screen.
 *
 * Pranks are written as `kind:what`, see pranks.ts:
 * names:A-B  mirrored:A  turned:A  size:A*times  missing:A  twin:A  moved:A  island:id
 * capitals:A-B  strayed:A>B  city:id  flags:A-B  seas:a-b
 * shifted:line@latitude  renamed:line>line  swapped:line-line  compass:how  title:page
 */
export interface AtlasPage {
  id: string;
  /** Middle of the projection. */
  centre: Spot;
  /** What has to be in the picture whatever the shape of the screen. */
  core: readonly Spot[];
  /** Where the room goes that is left over: 0 keeps the core at the left or at the top, 1 at the right or at the bottom. */
  lean?: readonly [number, number];
  names: readonly Code[];
  capitals: readonly Code[];
  flags: readonly Code[];
  seas: readonly string[];
  lines: readonly LineId[];
  easy: readonly string[];
  medium: readonly string[];
  hard: readonly string[];
}

type Draft = Omit<AtlasPage, "id" | "names" | "capitals" | "flags" | "seas" | "lines" | "easy" | "medium" | "hard"> & Record<"names" | "capitals" | "flags" | "seas" | "easy" | "medium" | "hard", string> & { lines?: string };

const list = (text = "") => text.split(/\s+/).filter(Boolean);

function bind(drafts: Record<string, Draft>): Readonly<Record<string, AtlasPage>> {
  return Object.fromEntries(Object.entries(drafts).map(([id, draft]) => [id, {
    ...draft, id, names: list(draft.names), capitals: list(draft.capitals), flags: list(draft.flags), seas: list(draft.seas), lines: list(draft.lines) as LineId[],
    easy: list(draft.easy), medium: list(draft.medium), hard: list(draft.hard),
  }]));
}

export const PAGES = bind({
  west: {
    centre: [3.5, 47.8], core: [[-11.4, 47], [-9.6, 37], [-3, 59], [15.8, 36.7], [18.4, 40.2], [15, 54.6]],
    names:"IRL GBR FRA ESP PRT DEU ITA CHE BEL AUT", capitals:"FRA ESP GBR IRL ITA DEU PRT AUT", flags:"FRA ESP IRL DEU ITA GBR PRT", seas:"atlantic north med",
    easy:"names:ESP-PRT names:FRA-ESP names:FRA-DEU names:GBR-IRL mirrored:ITA turned:ITA missing:ITA missing:IRL missing:FRA missing:GBR missing:PRT twin:IRL moved:IRL size:BEL*5 island:flounder capitals:FRA-ESP capitals:GBR-IRL strayed:FRA>ESP flags:GBR-IRL flags:FRA-ESP flags:DEU-ITA seas:north-med compass:down title:southeast",
    medium:"names:DEU-AUT missing:CHE missing:BEL size:DEU*0.35 size:CHE*3 size:PRT*0.4 capitals:ESP-PRT capitals:DEU-AUT flags:FRA-ITA flags:ESP-PRT seas:north-atlantic seas:atlantic-med compass:right title:east island:fib",
    hard: "names:AUT-CHE size:CHE*1.9 size:ITA*1.8 missing:NLD city:barcelona city:milan compass:eastwest",
  },
  north: {
    centre: [17.5, 62.5], core: [[2.6, 62], [31.5, 63], [26, 71.2], [9, 54.4], [24, 53.6], [12, 53.8]],
    names: "NOR SWE FIN DNK EST LVA LTU", capitals: "NOR SWE FIN DNK EST LVA LTU", flags: "NOR SWE FIN DNK EST LVA LTU", seas: "north baltic norwegian", lines: "circle",
    easy: "names:NOR-SWE names:SWE-FIN missing:FIN missing:DNK missing:SWE twin:DNK moved:DNK size:DNK*3 island:haddock capitals:NOR-SWE capitals:SWE-FIN strayed:DNK>SWE flags:SWE-FIN renamed:circle>equator compass:down title:southafrica",
    medium: "missing:EST missing:LVA missing:LTU size:LVA*2.6 size:DNK*0.4 capitals:DNK-NOR flags:NOR-SWE flags:LVA-LTU seas:north-baltic seas:norwegian-baltic shifted:circle@58 compass:left title:arabia island:fib",
    hard: "names:EST-LVA names:LVA-LTU mirrored:DNK size:LTU*1.9 capitals:EST-LVA capitals:LVA-LTU city:gothenburg city:bergen flags:EST-LTU flags:DNK-NOR renamed:circle>cancer compass:eastwest",
  },
  central: {
    centre: [14.5, 50.8], core: [[4.4, 50.5], [24.4, 52], [10, 57.6], [9, 45.6], [22.6, 45.8], [18, 56.6]],
    names:"DEU POL CZE AUT SVK HUN CHE", capitals:"DEU POL CZE AUT HUN CHE", flags:"DEU POL CZE AUT HUN SVK CHE", seas:"north baltic",
    easy:"names:DEU-CHE names:POL-CZE missing:CZE missing:AUT missing:CHE moved:CHE size:CHE*3 capitals:DEU-POL capitals:DEU-AUT strayed:AUT>DEU flags:DEU-POL compass:down title:westafrica island:carp",
    medium:"names:AUT-HUN names:DEU-AUT missing:SVK missing:HUN size:LUX*16 size:CZE*0.4 capitals:AUT-HUN capitals:CZE-AUT capitals:POL-CZE flags:AUT-HUN flags:CZE-POL seas:north-baltic compass:right title:caribbean",
    hard: "names:CZE-SVK names:AUT-CHE names:SVK-HUN mirrored:AUT size:SVK*1.8 city:krakow city:munich flags:CZE-SVK flags:AUT-CHE compass:eastwest",
  },
  med: {
    centre: [12, 38.5], core: [[-5.8, 38], [27, 38], [12, 46.8], [10, 28.6], [24, 29], [-4, 43.6]],
    names: "ESP FRA ITA GRC TUN DZA LBY MLT", capitals: "ESP ITA GRC TUN DZA LBY MLT", flags: "ESP FRA ITA GRC TUN LBY DZA", seas: "med ionian tyrrhenian",
    easy: "names:ESP-FRA names:FRA-ITA mirrored:ITA turned:ITA missing:ITA missing:GRC missing:LBY island:flounder capitals:ITA-GRC capitals:ESP-ITA strayed:GRC>ITA flags:ITA-GRC flags:ESP-FRA compass:down title:centralasia",
    medium: "names:TUN-LBY names:DZA-TUN missing:TUN size:ESP*0.4 size:ITA*0.45 capitals:DZA-TUN flags:TUN-LBY flags:ESP-GRC compass:left title:north island:prank",
    hard: "size:TUN*1.9 missing:HRV capitals:TUN-LBY city:milan city:barcelona flags:DZA-TUN seas:tyrrhenian-ionian compass:eastwest",
  },
  westafrica: {
    centre: [-1, 11.5], lean: [0.5, 0], core: [[-18.2, 14.5], [14.6, 12], [0, 20.6], [-8, -3.6], [9, -3.6]],
    names: "SEN MLI NER NGA GHA CIV GIN BFA MRT CMR LBR", capitals: "SEN MLI NER NGA GHA LBR", flags: "SEN MLI NER NGA GHA CIV CMR BFA", seas: "atlantic guinea", lines: "equator",
    easy: "names:MLI-NER names:GHA-CIV names:NGA-CMR missing:NGA missing:MLI missing:SEN twin:GHA moved:GHA island:mackerel capitals:NGA-GHA strayed:SEN>NGA flags:NGA-GHA flags:SEN-CIV shifted:equator@15 compass:down title:west",
    medium: "names:NER-NGA names:MRT-MLI missing:GHA missing:CIV missing:BFA size:LBR*4 size:NGA*0.4 capitals:SEN-MLI capitals:NGA-NER city:lagos flags:NGA-CMR flags:GHA-NER shifted:equator@8 compass:left title:eastafrica",
    hard: "names:GIN-LBR names:BFA-GHA missing:TGO missing:BEN size:GHA*1.8 capitals:MLI-NER capitals:LBR-GHA flags:BFA-GHA renamed:equator>capricorn compass:eastwest",
  },
  eastafrica: {
    centre: [39.5, 2.5], core: [[28.8, -2.5], [51.6, 11.8], [40, 14.8], [39, -11.4], [30, 8]],
    names:"ETH KEN SOM TZA UGA SSD RWA BDI", capitals:"ETH KEN SOM UGA TZA SSD", flags:"ETH KEN SOM TZA UGA SSD", seas:"indian aden", lines:"equator",
    easy:"names:KEN-SOM names:ETH-SOM names:ETH-KEN missing:SOM missing:KEN missing:ETH missing:TZA twin:UGA moved:UGA island:trout capitals:ETH-SOM capitals:ETH-KEN strayed:KEN>SOM flags:ETH-SOM flags:KEN-TZA seas:indian-aden renamed:equator>circle compass:down title:northamerica",
    medium:"names:KEN-TZA names:UGA-KEN missing:UGA missing:SSD size:SOM*0.35 capitals:KEN-TZA capitals:KEN-UGA city:daressalaam flags:UGA-KEN flags:SOM-SSD shifted:equator@9 shifted:equator@-7 compass:right title:southeast island:prank",
    hard: "names:RWA-BDI names:SSD-UGA size:KEN*1.9 capitals:UGA-SSD capitals:SOM-TZA flags:ETH-SSD renamed:equator>cancer compass:eastwest",
  },
  southafrica: {
    centre: [29, -22], lean: [0.5, 0.3], core: [[4.4, -27], [50.8, -15.5], [20, -38.6], [33, -7], [47, -25.8]],
    names:"ZAF NAM BWA ZWE ZMB MOZ AGO MDG", capitals:"NAM BWA ZWE ZMB MOZ AGO", flags:"ZAF NAM BWA ZWE ZMB MOZ MDG AGO", seas:"atlantic indian", lines:"capricorn",
    easy:"names:ZAF-NAM names:AGO-NAM turned:MDG missing:MDG missing:BWA missing:NAM missing:ZAF twin:MDG moved:MDG size:MDG*0.3 island:flounder capitals:AGO-MOZ strayed:NAM>ZAF flags:BWA-ZAF flags:MDG-NAM seas:atlantic-indian compass:down title:central",
    medium:"names:NAM-BWA names:ZWE-MOZ missing:ZWE missing:ZMB size:MDG*2 capitals:NAM-ZWE capitals:MOZ-ZWE flags:MOZ-MDG flags:NAM-AGO renamed:capricorn>equator compass:left title:southamerica island:fib",
    hard: "names:ZMB-ZWE names:AGO-ZMB mirrored:MDG missing:LSO size:LSO*5 size:BWA*2 capitals:ZMB-ZWE capitals:NAM-BWA flags:ZMB-ZWE shifted:capricorn@-12 renamed:capricorn>cancer compass:eastwest",
  },
  arabia: {
    centre: [47.5, 22], lean: [0.5, 0.1], core: [[34.6, 26], [61.4, 22], [48, 31.8], [44.6, 11.8], [59, 12.4]],
    names: "SAU YEM OMN ARE QAT KWT IRQ IRN JOR ERI", capitals: "SAU YEM OMN ARE KWT", flags: "YEM OMN ARE QAT KWT JOR ERI", seas: "red arabian aden", lines: "cancer",
    easy: "names:YEM-OMN missing:OMN missing:YEM missing:SAU twin:ARE size:QAT*9 island:mackerel capitals:SAU-OMN strayed:SAU>YEM flags:YEM-OMN flags:JOR-OMN seas:red-arabian renamed:cancer>equator compass:down title:northatlantic",
    medium: "names:QAT-KWT names:ARE-OMN missing:ARE missing:JOR moved:JOR size:KWT*5 capitals:YEM-OMN city:dubai flags:QAT-OMN flags:ERI-JOR seas:aden-arabian compass:right title:oceania",
    hard: "missing:QAT missing:KWT size:ARE*1.7 capitals:ARE-KWT city:jeddah flags:ARE-KWT seas:red-aden shifted:cancer@16 compass:eastwest",
  },
  centralasia: {
    centre: [67, 45.5], lean: [0.5, 1], core: [[47.6, 44], [85, 48], [68, 55.6], [62, 36.3], [72, 37]],
    names:"KAZ UZB TKM KGZ TJK RUS CHN", capitals:"KAZ UZB TKM KGZ TJK", flags:"KAZ UZB TKM KGZ TJK", seas:"caspian",
    easy:"names:KAZ-UZB names:KAZ-CHN missing:KAZ missing:UZB capitals:KAZ-UZB strayed:KAZ>TKM flags:KAZ-UZB flags:KAZ-TKM compass:down title:southamerica",
    medium:"names:UZB-TKM missing:KGZ missing:TKM size:KAZ*0.25 size:KGZ*2.4 capitals:KAZ-KGZ capitals:UZB-TKM city:almaty flags:KAZ-KGZ flags:UZB-TKM compass:left title:northafrica",
    hard: "names:KGZ-TJK names:UZB-KGZ missing:TJK size:TJK*2 size:UZB*1.8 capitals:KGZ-TJK city:samarkand flags:KGZ-TJK flags:UZB-TJK compass:eastwest",
  },
  southasia: {
    centre: [81, 17], lean: [0.5, 0], core: [[65.4, 22], [98.4, 20], [80, 29.6], [80, 3.2], [73, 11]],
    names:"IND LKA BGD NPL BTN MMR PAK", capitals:"IND BGD NPL MMR", flags:"IND LKA BGD NPL MMR PAK", seas:"arabian bengal", lines:"cancer",
    easy:"names:IND-BGD names:IND-MMR missing:LKA missing:IND turned:LKA twin:LKA size:LKA*4 size:IND*0.35 island:trout capitals:IND-BGD strayed:IND>MMR flags:IND-LKA flags:IND-BGD renamed:cancer>equator compass:down title:westafrica",
    medium:"names:BGD-MMR missing:BGD missing:NPL missing:MMR moved:LKA size:LKA*0.3 size:BGD*3 city:mumbai capitals:NPL-BGD capitals:IND-NPL flags:LKA-MMR flags:BGD-PAK seas:arabian-bengal compass:right title:southafrica island:prank",
    hard: "names:NPL-BTN missing:BTN size:NPL*2.4 city:yangon capitals:BGD-MMR shifted:cancer@14 renamed:cancer>circle compass:eastwest",
  },
  southeast: {
    centre: [113, 6], lean: [0.5, 0], core: [[95.2, 5], [131, 0], [103, 22.4], [115, -9.4], [122, 19]],
    names:"THA VNM MYS IDN PHL LAO KHM", capitals:"THA VNM PHL KHM LAO MYS", flags:"THA VNM MYS IDN PHL KHM", seas:"indian java celebes", lines:"equator",
    easy:"names:THA-MYS names:MYS-IDN names:VNM-PHL missing:PHL missing:IDN missing:THA missing:MYS size:PHL*0.3 capitals:THA-PHL capitals:MYS-PHL strayed:PHL>MYS flags:MYS-IDN flags:THA-PHL shifted:equator@13 compass:down title:med",
    medium:"names:THA-VNM names:VNM-LAO turned:PHL missing:VNM missing:KHM size:KHM*2.4 capitals:THA-VNM city:saigon flags:PHL-IDN flags:VNM-THA seas:indian-java renamed:equator>capricorn compass:left title:eastafrica island:nowhere",
    hard: "names:LAO-KHM mirrored:PHL missing:LAO size:BRN*18 capitals:LAO-VNM capitals:THA-KHM flags:THA-KHM seas:java-celebes compass:eastwest",
  },
  oceania: {
    centre: [146, -24], lean: [0.5, 0.3], core: [[111, -27], [179.4, -36], [142, 2.6], [169, -47.4], [146, -43.6], [179, -17]],
    names:"AUS NZL PNG FJI VUT SLB IDN", capitals:"AUS NZL PNG FJI", flags:"AUS NZL PNG FJI IDN", seas:"indian coral tasman pacific", lines:"equator capricorn",
    easy:"names:AUS-NZL names:AUS-PNG turned:AUS missing:NZL missing:AUS twin:NZL moved:NZL size:AUS*0.25 island:haddock capitals:AUS-NZL strayed:NZL>AUS flags:AUS-PNG flags:AUS-IDN seas:indian-pacific compass:down title:northatlantic",
    medium:"names:PNG-IDN mirrored:AUS turned:NZL missing:PNG size:NZL*3 city:sydney city:auckland capitals:PNG-NZL flags:NZL-PNG flags:FJI-IDN swapped:equator-capricorn compass:right title:southasia",
    hard: "names:VUT-FJI names:SLB-VUT mirrored:NZL size:PNG*2 size:NZL*0.4 island:sandy capitals:PNG-FJI seas:coral-tasman shifted:capricorn@-34 compass:eastwest",
  },
  southamerica: {
    centre: [-60, -20], core: [[-81.6, -5], [-34.6, -8], [-72, 12.6], [-68, -55.6]],
    names: "BRA ARG CHL PER COL VEN BOL PRY URY ECU", capitals: "BRA ARG CHL PER COL VEN", flags: "BRA ARG CHL PER BOL URY", seas: "pacific atlantic", lines: "equator capricorn",
    easy: "names:BRA-ARG names:ARG-CHL names:BRA-PER missing:BRA missing:ARG missing:PER twin:URY island:carp capitals:BRA-ARG capitals:PER-BRA strayed:BRA>ARG flags:BRA-ARG flags:PER-BRA seas:pacific-atlantic compass:down title:eastafrica",
    medium: "names:COL-VEN names:PER-BOL missing:BOL missing:CHL missing:ECU size:URY*5 moved:URY capitals:PER-COL capitals:CHL-ARG city:rio flags:PER-CHL flags:BOL-PER swapped:equator-capricorn shifted:equator@-17 compass:left title:southafrica island:fib",
    hard: "names:PRY-URY names:PER-ECU missing:PRY missing:URY size:BOL*2 size:PRY*2 capitals:COL-VEN city:saopaulo flags:ARG-URY shifted:capricorn@-10 compass:eastwest",
  },
  caribbean: {
    centre: [-77, 16.5], core: [[-92, 15], [-61.4, 13], [-78, 27], [-80, 4.6], [-91, 21.4]],
    names:"CUB JAM HTI DOM HND NIC CRI PAN MEX COL VEN", capitals:"CUB PAN CRI NIC VEN HTI", flags:"CUB JAM DOM CRI PAN VEN HND", seas:"caribbean atlantic pacific",
    easy:"names:CUB-JAM names:COL-VEN names:MEX-HND missing:CUB missing:PAN twin:CUB moved:CUB size:JAM*7 island:trout capitals:CUB-PAN capitals:CUB-VEN strayed:CUB>VEN flags:CUB-JAM flags:CUB-VEN seas:caribbean-pacific compass:down title:med",
    medium:"names:CRI-PAN names:HTI-DOM mirrored:CUB missing:NIC missing:HTI missing:DOM size:CUB*0.3 capitals:CRI-PAN flags:PAN-CRI flags:DOM-JAM seas:atlantic-pacific seas:atlantic-caribbean compass:right title:southeast island:prank",
    hard: "names:HND-NIC missing:JAM missing:CRI moved:JAM size:HND*1.8 capitals:NIC-CRI capitals:HTI-PAN flags:HND-CRI compass:eastwest",
  },
  northamerica: {
    centre: [-98, 45], core: [[-166, 62], [-52, 48], [-95, 71], [-94, 14], [-132, 35]],
    names:"CAN USA MEX CUB Greenland", capitals:"CAN USA MEX CUB", flags:"CAN USA MEX CUB", seas:"pacific atlantic hudson labrador", lines:"cancer circle",
    easy:"names:CAN-USA names:USA-MEX missing:MEX missing:CAN missing:USA size:MEX*0.35 island:flounder capitals:CAN-USA capitals:USA-MEX strayed:USA>CAN flags:CAN-USA flags:USA-MEX seas:pacific-atlantic compass:down title:southamerica",
    medium:"missing:CUB moved:CUB size:USA*0.5 twin:CUB city:newyork city:toronto capitals:MEX-CUB flags:MEX-CUB seas:pacific-hudson renamed:cancer>equator compass:left title:centralasia island:nowhere",
    hard: "size:MEX*1.9 city:chicago seas:hudson-labrador swapped:cancer-circle shifted:cancer@32.5 compass:eastwest",
  },
  northatlantic: {
    centre: [-14, 62], core: [[-46, 60], [11, 59.6], [-22, 71], [-4, 50], [-40, 66]],
    names:"ISL IRL GBR NOR Greenland", capitals:"ISL IRL GBR NOR", flags:"ISL IRL GBR NOR", seas:"atlantic norwegian north greenland", lines:"circle",
    easy:"names:GBR-IRL names:NOR-GBR missing:ISL missing:GBR missing:IRL twin:ISL twin:IRL moved:ISL size:ISL*4 size:ISL*0.25 island:haddock capitals:GBR-IRL capitals:GBR-ISL strayed:GBR>ISL flags:GBR-IRL flags:GBR-NOR seas:atlantic-north renamed:circle>equator compass:down title:southasia",
    medium:"names:ISL-IRL names:ISL-Greenland turned:ISL turned:GBR moved:IRL size:GBR*0.4 capitals:ISL-IRL capitals:NOR-ISL flags:IRL-ISL seas:atlantic-greenland compass:right title:arabia island:fib",
    hard: "mirrored:ISL island:frisland island:brasil size:GBR*1.8 flags:ISL-NOR seas:north-norwegian seas:norwegian-greenland shifted:circle@59 compass:eastwest",
  },
});

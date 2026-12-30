import type { Locale } from "@/lib/types";
import type { Code } from "./pages";

type Words = Record<Locale, string>;
const w = (en: string, de: string): Words => ({ en, de });

/** Where a country lies; stands after "lies" and "liegt". */
export const WHERE: Record<Code, Words> = {
  ITA: w("south of Switzerland and juts out into the Mediterranean", "südlich der Schweiz und ragt ins Mittelmeer"), IRL: w("west of Great Britain", "westlich von Großbritannien"), FRA: w("between Spain and Germany", "zwischen Spanien und Deutschland"), GBR: w("between Ireland and the North Sea", "zwischen Irland und der Nordsee"),
  PRT: w("west of Spain, on the Atlantic", "westlich von Spanien am Atlantik"), CHE: w("between France and Austria", "zwischen Frankreich und Österreich"), BEL: w("between France and the Netherlands", "zwischen Frankreich und den Niederlanden"), NLD: w("north of Belgium", "nördlich von Belgien"),
  FIN: w("between Sweden and Russia", "zwischen Schweden und Russland"), DNK: w("north of Germany", "nördlich von Deutschland"), SWE: w("between Norway and Finland", "zwischen Norwegen und Finnland"), EST: w("north of Latvia", "nördlich von Lettland"), LVA: w("between Estonia and Lithuania", "zwischen Estland und Litauen"), LTU: w("south of Latvia", "südlich von Lettland"),
  CZE: w("between Germany and Slovakia", "zwischen Deutschland und der Slowakei"), AUT: w("between Switzerland and Hungary", "zwischen der Schweiz und Ungarn"), SVK: w("between Poland and Hungary", "zwischen Polen und Ungarn"), HUN: w("between Austria and Romania", "zwischen Österreich und Rumänien"),
  GRC: w("between Italy and Turkey", "zwischen Italien und der Türkei"), LBY: w("between Algeria and Egypt", "zwischen Algerien und Ägypten"), TUN: w("between Algeria and Libya", "zwischen Algerien und Libyen"), HRV: w("on the Adriatic, across from Italy", "an der Adria gegenüber von Italien"),
  NGA: w("between Benin and Cameroon", "zwischen Benin und Kamerun"), MLI: w("between Mauritania and Niger", "zwischen Mauretanien und Niger"), SEN: w("on the Atlantic, south of Mauritania", "am Atlantik, südlich von Mauretanien"), GHA: w("between Ivory Coast and Togo", "zwischen Côte d’Ivoire und Togo"),
  CIV: w("between Liberia and Ghana", "zwischen Liberia und Ghana"), BFA: w("between Mali and Ghana", "zwischen Mali und Ghana"), TGO: w("between Ghana and Benin", "zwischen Ghana und Benin"), BEN: w("between Togo and Nigeria", "zwischen Togo und Nigeria"),
  SOM: w("on the Horn of Africa, east of Ethiopia", "am Horn von Afrika, östlich von Äthiopien"), KEN: w("between Uganda and Somalia", "zwischen Uganda und Somalia"), ETH: w("between Sudan and Somalia", "zwischen dem Sudan und Somalia"), TZA: w("south of Kenya", "südlich von Kenia"),
  UGA: w("west of Kenya", "westlich von Kenia"), SSD: w("between Sudan and Uganda", "zwischen dem Sudan und Uganda"),
  MDG: w("east of Mozambique, in the Indian Ocean", "östlich von Mosambik im Indischen Ozean"), BWA: w("between Namibia and Zimbabwe", "zwischen Namibia und Simbabwe"), NAM: w("between Angola and South Africa", "zwischen Angola und Südafrika"), ZAF: w("at the southern tip of Africa", "an der Südspitze Afrikas"),
  ZWE: w("between Botswana and Mozambique", "zwischen Botswana und Mosambik"), ZMB: w("between Angola and Malawi", "zwischen Angola und Malawi"), LSO: w("inside South Africa", "mitten in Südafrika"),
  OMN: w("in the south-east of the Arabian Peninsula", "im Südosten der Arabischen Halbinsel"), YEM: w("south of Saudi Arabia", "südlich von Saudi-Arabien"), SAU: w("between Jordan and Yemen", "zwischen Jordanien und dem Jemen"), QAT: w("on a peninsula east of Saudi Arabia", "auf einer Halbinsel östlich von Saudi-Arabien"),
  ARE: w("between Saudi Arabia and Oman", "zwischen Saudi-Arabien und Oman"), JOR: w("north-west of Saudi Arabia", "nordwestlich von Saudi-Arabien"), KWT: w("between Iraq and Saudi Arabia", "zwischen dem Irak und Saudi-Arabien"),
  KAZ: w("between Russia and Uzbekistan", "zwischen Russland und Usbekistan"), UZB: w("between Kazakhstan and Turkmenistan", "zwischen Kasachstan und Turkmenistan"), KGZ: w("between Kazakhstan and Tajikistan", "zwischen Kasachstan und Tadschikistan"), TKM: w("between Uzbekistan and Iran", "zwischen Usbekistan und dem Iran"), TJK: w("between Kyrgyzstan and Afghanistan", "zwischen Kirgisistan und Afghanistan"),
  LKA: w("off the southern tip of India", "vor der Südspitze Indiens"), IND: w("between Pakistan and Myanmar", "zwischen Pakistan und Myanmar"), BGD: w("between India and Myanmar", "zwischen Indien und Myanmar"), NPL: w("between India and China", "zwischen Indien und China"), MMR: w("between Bangladesh and Thailand", "zwischen Bangladesch und Thailand"), BTN: w("between India and China", "zwischen Indien und China"),
  PHL: w("north-east of Borneo", "nordöstlich von Borneo"), IDN: w("between the Indian and the Pacific Ocean", "zwischen dem Indischen Ozean und dem Pazifik"), THA: w("between Myanmar and Cambodia", "zwischen Myanmar und Kambodscha"), MYS: w("between Thailand and Indonesia", "zwischen Thailand und Indonesien"),
  VNM: w("east of Laos and Cambodia", "östlich von Laos und Kambodscha"), KHM: w("between Thailand and Vietnam", "zwischen Thailand und Vietnam"), LAO: w("between Thailand and Vietnam", "zwischen Thailand und Vietnam"),
  NZL: w("south-east of Australia", "südöstlich von Australien"), AUS: w("between the Indian and the Pacific Ocean", "zwischen dem Indischen Ozean und dem Pazifik"), PNG: w("north of Australia", "nördlich von Australien"),
  BRA: w("in the east of South America", "im Osten Südamerikas"), ARG: w("between Chile and the Atlantic", "zwischen Chile und dem Atlantik"), PER: w("between Ecuador and Chile", "zwischen Ecuador und Chile"), URY: w("between Argentina and Brazil", "zwischen Argentinien und Brasilien"),
  BOL: w("between Peru and Paraguay", "zwischen Peru und Paraguay"), CHL: w("between Argentina and the Pacific", "zwischen Argentinien und dem Pazifik"), ECU: w("between Colombia and Peru", "zwischen Kolumbien und Peru"), PRY: w("between Bolivia and Argentina", "zwischen Bolivien und Argentinien"),
  CUB: w("south of Florida", "südlich von Florida"), PAN: w("between Costa Rica and Colombia", "zwischen Costa Rica und Kolumbien"), NIC: w("between Honduras and Costa Rica", "zwischen Honduras und Costa Rica"), HTI: w("west of the Dominican Republic, on the same island", "westlich der Dominikanischen Republik auf derselben Insel"), DOM: w("east of Haiti, on the same island", "östlich von Haiti auf derselben Insel"),
  JAM: w("south of Cuba", "südlich von Kuba"), CRI: w("between Nicaragua and Panama", "zwischen Nicaragua und Panama"),
  MEX: w("between the United States and Guatemala", "zwischen den Vereinigten Staaten und Guatemala"), CAN: w("north of the United States", "nördlich der Vereinigten Staaten"), USA: w("between Canada and Mexico", "zwischen Kanada und Mexiko"),
  ISL: w("between Greenland and Norway", "zwischen Grönland und Norwegen"),
};

/** What tells a flag from the others on its page; an equals sign stands for "is", all others go with "shows". */
export const FLAG_SIGNS: Record<Code, Words> = {
  FRA: w("=blue, white and red", "=blau, weiß und rot"), ESP: w("=red, yellow and red", "=rot, gelb und rot"), IRL: w("=green, white and orange", "=grün, weiß und orange"), DEU: w("=black, red and gold", "=schwarz, rot und gold"), ITA: w("=green, white and red", "=grün, weiß und rot"), GBR: w("=the Union Jack", "=der Union Jack"), PRT: w("=green and red", "=grün und rot"),
  NOR: w("a blue cross on red", "ein blaues Kreuz auf Rot"), SWE: w("a yellow cross on blue", "ein gelbes Kreuz auf Blau"), FIN: w("a blue cross on white", "ein blaues Kreuz auf Weiß"), DNK: w("a white cross on red", "ein weißes Kreuz auf Rot"), ISL: w("a red cross on blue", "ein rotes Kreuz auf Blau"),
  EST: w("=blue, black and white", "=blau, schwarz und weiß"), LVA: w("a white stripe on dark red", "einen weißen Streifen auf Dunkelrot"), LTU: w("=yellow, green and red", "=gelb, grün und rot"),
  POL: w("=white at the top and red below", "=oben weiß und unten rot"), CZE: w("a blue triangle", "ein blaues Dreieck"), AUT: w("=red, white and red", "=rot, weiß und rot"), HUN: w("=red, white and green", "=rot, weiß und grün"), SVK: w("a white double cross", "ein weißes Doppelkreuz"), CHE: w("=a red square with a white cross", "=ein rotes Quadrat mit weißem Kreuz"),
  GRC: w("blue stripes and a white cross", "blaue Streifen und ein weißes Kreuz"), TUN: w("a red crescent in a white circle", "einen roten Halbmond im weißen Kreis"), LBY: w("=red, black and green", "=rot, schwarz und grün"), DZA: w("=green and white with a red crescent", "=grün und weiß mit rotem Halbmond"),
  SEN: w("a green star", "einen grünen Stern"), MLI: w("=green, yellow and red", "=grün, gelb und rot"), NER: w("an orange circle", "einen orangen Kreis"), NGA: w("=green, white and green", "=grün, weiß und grün"), GHA: w("a black star", "einen schwarzen Stern"), CIV: w("=orange, white and green", "=orange, weiß und grün"), CMR: w("a yellow star on a red stripe", "einen gelben Stern auf rotem Streifen"), BFA: w("a yellow star on red and green", "einen gelben Stern auf Rot und Grün"),
  ETH: w("a star in a blue circle", "einen Stern im blauen Kreis"), KEN: w("a shield and two spears", "einen Schild mit zwei Speeren"), SOM: w("a white star on light blue", "einen weißen Stern auf Hellblau"), TZA: w("a slanting black stripe", "einen schrägen schwarzen Streifen"), UGA: w("a crowned crane", "einen Kronenkranich"), SSD: w("a blue triangle with a yellow star", "ein blaues Dreieck mit gelbem Stern"),
  ZAF: w("a green Y on its side", "ein liegendes grünes Ypsilon"), NAM: w("a yellow sun", "eine gelbe Sonne"), BWA: w("a black stripe on light blue", "einen schwarzen Streifen auf Hellblau"), ZWE: w("the Zimbabwe Bird", "den Simbabwe-Vogel"), ZMB: w("an orange eagle", "einen orangen Adler"), MOZ: w("a red triangle with a yellow star", "ein rotes Dreieck mit gelbem Stern"), MDG: w("=white, red and green", "=weiß, rot und grün"), AGO: w("=red at the top and black below", "=oben rot und unten schwarz"),
  YEM: w("=red, white and black", "=rot, weiß und schwarz"), OMN: w("a curved dagger", "einen Krummdolch"), ARE: w("=red, green, white and black", "=rot, grün, weiß und schwarz"), QAT: w("a jagged white edge", "einen gezackten weißen Rand"), KWT: w("a black trapezium", "ein schwarzes Trapez"), JOR: w("a red triangle with a white star", "ein rotes Dreieck mit weißem Stern"), ERI: w("an olive wreath", "einen Olivenkranz"),
  KAZ: w("a sun above an eagle", "eine Sonne über einem Adler"), UZB: w("a crescent and twelve stars", "einen Halbmond und zwölf Sterne"), TKM: w("carpet patterns", "Teppichmuster"), KGZ: w("a yellow sun on red", "eine gelbe Sonne auf Rot"), TJK: w("a crown and seven stars", "eine Krone und sieben Sterne"),
  IND: w("a blue wheel", "ein blaues Rad"), LKA: w("a lion with a sword", "einen Löwen mit Schwert"), BGD: w("a red disc on green", "einen roten Kreis auf Grün"), NPL: w("=two triangles, not a rectangle", "=kein Rechteck, sondern zwei Dreiecke"), MMR: w("a big white star", "einen großen weißen Stern"), PAK: w("a white crescent on green", "einen weißen Halbmond auf Grün"),
  THA: w("a broad blue stripe", "einen breiten blauen Streifen"), VNM: w("a yellow star on red", "einen gelben Stern auf Rot"), MYS: w("a crescent and red stripes", "einen Halbmond und rote Streifen"), IDN: w("=red at the top and white below", "=oben rot und unten weiß"), PHL: w("a sun in a white triangle", "eine Sonne im weißen Dreieck"), KHM: w("the temple of Angkor Wat", "den Tempel Angkor Wat"),
  AUS: w("the Union Jack and white stars", "den Union Jack und weiße Sterne"), NZL: w("the Union Jack and red stars", "den Union Jack und rote Sterne"), PNG: w("a bird of paradise", "einen Paradiesvogel"), FJI: w("the Union Jack on light blue", "den Union Jack auf Hellblau"),
  BRA: w("a starry sky on a yellow diamond", "einen Sternenhimmel auf gelber Raute"), ARG: w("a sun between light blue stripes", "eine Sonne zwischen hellblauen Streifen"), CHL: w("a white star on a blue square", "einen weißen Stern im blauen Quadrat"), PER: w("=red, white and red", "=rot, weiß und rot"), BOL: w("=red, yellow and green", "=rot, gelb und grün"), URY: w("a sun in the corner and blue stripes", "eine Sonne in der Ecke und blaue Streifen"),
  CUB: w("a white star in a red triangle", "einen weißen Stern im roten Dreieck"), JAM: w("a golden diagonal cross", "ein goldenes Schrägkreuz"), DOM: w("a white cross on blue and red", "ein weißes Kreuz auf Blau und Rot"), CRI: w("a broad red stripe in the middle", "einen breiten roten Streifen in der Mitte"), PAN: w("two stars in four fields", "zwei Sterne in vier Feldern"), VEN: w("eight stars in an arc", "acht Sterne im Bogen"), HND: w("five stars between two stripes", "fünf Sterne zwischen zwei Streifen"),
  CAN: w("a maple leaf", "ein Ahornblatt"), USA: w("stars and stripes", "Sterne und Streifen"), MEX: w("an eagle with a snake", "einen Adler mit Schlange"),
};

/** Two seas that were swapped, in the order of the prank. */
export const SEA_PAIRS: Record<string, Words> = {
  "north-med": w("The North Sea is in the north of Europe, the Mediterranean in the south.", "Die Nordsee liegt im Norden Europas, das Mittelmeer im Süden."),
  "north-atlantic": w("The North Sea is east of Great Britain, the Atlantic west of it.", "Die Nordsee liegt östlich von Großbritannien, der Atlantik westlich davon."),
  "atlantic-north": w("The Atlantic is west of Great Britain, the North Sea east of it.", "Der Atlantik liegt westlich von Großbritannien, die Nordsee östlich davon."),
  "atlantic-med": w("The Atlantic is west of France, the Mediterranean south of it.", "Der Atlantik liegt westlich von Frankreich, das Mittelmeer südlich davon."),
  "north-baltic": w("The North Sea is west of Denmark, the Baltic Sea east of it.", "Die Nordsee liegt westlich von Dänemark, die Ostsee östlich davon."),
  "norwegian-baltic": w("The Norwegian Sea is west of Norway, the Baltic Sea east of Sweden.", "Das Europäische Nordmeer liegt westlich von Norwegen, die Ostsee östlich von Schweden."),
  "tyrrhenian-ionian": w("The Tyrrhenian Sea is west of Italy’s boot, the Ionian Sea south-east of it.", "Das Tyrrhenische Meer liegt westlich von Italiens Stiefel, das Ionische Meer südöstlich davon."),
  "indian-aden": w("The Indian Ocean is east of Somalia, the Gulf of Aden north of it.", "Der Indische Ozean liegt östlich von Somalia, der Golf von Aden nördlich davon."),
  "atlantic-indian": w("The Atlantic is west of Africa, the Indian Ocean east of it.", "Der Atlantik liegt westlich von Afrika, der Indische Ozean östlich davon."),
  "red-arabian": w("The Red Sea is west of the Arabian Peninsula, the Arabian Sea south-east of it.", "Das Rote Meer liegt westlich der Arabischen Halbinsel, das Arabische Meer südöstlich davon."),
  "aden-arabian": w("The Gulf of Aden is south of Yemen, the Arabian Sea south-east of Oman.", "Der Golf von Aden liegt südlich des Jemen, das Arabische Meer südöstlich von Oman."),
  "red-aden": w("The Red Sea is west of Yemen, the Gulf of Aden south of it.", "Das Rote Meer liegt westlich des Jemen, der Golf von Aden südlich davon."),
  "arabian-bengal": w("The Arabian Sea is west of India, the Bay of Bengal east of it.", "Das Arabische Meer liegt westlich von Indien, der Golf von Bengalen östlich davon."),
  "indian-java": w("The Indian Ocean is south of Java, the Java Sea north of it.", "Der Indische Ozean liegt südlich von Java, die Javasee nördlich davon."),
  "java-celebes": w("The Java Sea is south of Borneo, the Celebes Sea east of it.", "Die Javasee liegt südlich von Borneo, die Celebessee östlich davon."),
  "indian-pacific": w("The Indian Ocean is west of Australia, the Pacific east of it.", "Der Indische Ozean liegt westlich von Australien, der Pazifik östlich davon."),
  "coral-tasman": w("The Coral Sea is north-east of Australia, the Tasman Sea between Australia and New Zealand.", "Das Korallenmeer liegt nordöstlich von Australien, die Tasmansee zwischen Australien und Neuseeland."),
  "pacific-atlantic": w("The Pacific is west of the Americas, the Atlantic east of them.", "Der Pazifik liegt westlich von Amerika, der Atlantik östlich davon."),
  "atlantic-pacific": w("The Atlantic is east of the Americas, the Pacific west of them.", "Der Atlantik liegt östlich von Amerika, der Pazifik westlich davon."),
  "caribbean-pacific": w("The Caribbean Sea is north-east of Central America, the Pacific south-west of it.", "Das Karibische Meer liegt nordöstlich von Mittelamerika, der Pazifik südwestlich davon."),
  "atlantic-caribbean": w("The Atlantic is north of Haiti, the Caribbean Sea south of it.", "Der Atlantik liegt nördlich von Haiti, das Karibische Meer südlich davon."),
  "pacific-hudson": w("The Pacific is west of Canada, Hudson Bay reaches deep into it.", "Der Pazifik liegt westlich von Kanada, die Hudson Bay ragt tief hinein."),
  "hudson-labrador": w("Hudson Bay reaches deep into Canada, the Labrador Sea is between Canada and Greenland.", "Die Hudson Bay ragt tief nach Kanada hinein, die Labradorsee liegt zwischen Kanada und Grönland."),
  "atlantic-greenland": w("The Atlantic is south of Iceland, the Greenland Sea north of it.", "Der Atlantik liegt südlich von Island, die Grönlandsee nördlich davon."),
  "north-norwegian": w("The North Sea is south-west of Norway, the Norwegian Sea north-west of it.", "Die Nordsee liegt südwestlich von Norwegen, das Europäische Nordmeer nordwestlich davon."),
  "norwegian-greenland": w("The Norwegian Sea is off Norway, the Greenland Sea off Greenland.", "Das Europäische Nordmeer liegt vor Norwegen, die Grönlandsee vor Grönland."),
};

/** How a country really lies that was mirrored or stood on its head. */
export const SHAPES: Record<string, Words> = {
  "mirrored:ITA": w("The toe of Italy’s boot points west.", "Bei Italien zeigt die Stiefelspitze nach Westen."),
  "turned:ITA": w("Italy’s boot points south, into the sea.", "Italiens Stiefel ragt nach Süden ins Meer."),
  "mirrored:DNK": w("Denmark’s peninsula is in the west, its islands are in the east.", "Dänemarks Halbinsel liegt im Westen, die Inseln im Osten."),
  "mirrored:AUT": w("Austria’s narrow end is in the west.", "Österreichs schmales Ende liegt im Westen."),
  "turned:MDG": w("Madagascar’s pointed end is in the north.", "Madagaskars Spitze liegt im Norden."),
  "mirrored:MDG": w("Madagascar’s straight coast faces east.", "Madagaskars gerade Küste liegt im Osten."),
  "turned:LKA": w("Sri Lanka’s pointed end is in the north.", "Sri Lankas Spitze liegt im Norden."),
  "turned:PHL": w("Luzon, the largest island of the Philippines, is in the north.", "Luzon, die größte Insel der Philippinen, liegt im Norden."),
  "mirrored:PHL": w("Palawan, the long narrow island, is in the west.", "Palawan, die lange schmale Insel, liegt im Westen."),
  "turned:AUS": w("Cape York, Australia’s pointed tip, is in the north.", "Kap York, Australiens Spitze, liegt im Norden."),
  "mirrored:AUS": w("Cape York, Australia’s pointed tip, is in the north-east.", "Kap York, Australiens Spitze, liegt im Nordosten."),
  "turned:NZL": w("New Zealand’s long thin tip is in the north.", "Neuseelands langer dünner Zipfel liegt im Norden."),
  "mirrored:NZL": w("New Zealand runs from the south-west to the north-east.", "Neuseeland zieht sich von Südwesten nach Nordosten."),
  "mirrored:CUB": w("Cuba’s broad end is in the east.", "Kubas breites Ende liegt im Osten."),
  "turned:ISL": w("Iceland’s ragged Westfjords are in the north-west.", "Islands zerklüftete Westfjorde liegen im Nordwesten."),
  "mirrored:ISL": w("Iceland’s ragged Westfjords are in the north-west.", "Islands zerklüftete Westfjorde liegen im Nordwesten."),
  "turned:GBR": w("Scotland is in the north of the United Kingdom.", "Schottland liegt im Norden des Vereinigten Königreichs."),
};

/** Where a line really runs, by page and line. */
export const RUNS: Record<string, Words> = {
  "north/circle": w("The Arctic Circle crosses Norway, Sweden and Finland.", "Der Polarkreis läuft durch Norwegen, Schweden und Finnland."),
  "northatlantic/circle": w("The Arctic Circle just misses the main island of Iceland.", "Der Polarkreis läuft knapp an Islands Hauptinsel vorbei."),
  "westafrica/equator": w("The Equator runs south of West Africa, across the sea.", "Der Äquator läuft südlich von Westafrika durchs Meer."),
  "eastafrica/equator": w("The Equator crosses Uganda, Kenya and Somalia.", "Der Äquator läuft durch Uganda, Kenia und Somalia."),
  "southafrica/capricorn": w("The Tropic of Capricorn crosses Namibia, Botswana and Madagascar.", "Der südliche Wendekreis läuft durch Namibia, Botswana und Madagaskar."),
  "arabia/cancer": w("The Tropic of Cancer crosses Saudi Arabia, the Emirates and Oman.", "Der nördliche Wendekreis läuft durch Saudi-Arabien, die Emirate und Oman."),
  "southasia/cancer": w("The Tropic of Cancer crosses India, Bangladesh and Myanmar.", "Der nördliche Wendekreis läuft durch Indien, Bangladesch und Myanmar."),
  "southeast/equator": w("The Equator crosses Indonesia.", "Der Äquator läuft durch Indonesien."),
  "oceania/capricorn": w("The Tropic of Capricorn crosses the middle of Australia.", "Der südliche Wendekreis läuft mitten durch Australien."),
  "southamerica/equator": w("The Equator crosses Ecuador, Colombia and Brazil.", "Der Äquator läuft durch Ecuador, Kolumbien und Brasilien."),
  "southamerica/capricorn": w("The Tropic of Capricorn crosses Chile, Argentina, Paraguay and Brazil.", "Der südliche Wendekreis läuft durch Chile, Argentinien, Paraguay und Brasilien."),
  "northamerica/cancer": w("The Tropic of Cancer crosses Mexico and runs just north of Cuba.", "Der nördliche Wendekreis läuft durch Mexiko und knapp nördlich an Kuba vorbei."),
};

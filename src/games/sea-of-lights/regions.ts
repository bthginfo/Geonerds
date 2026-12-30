import type { Locale } from "@/lib/types";

export interface Region {
  /** For the list of results. */
  name: string;
  /** As it stands in "Light up …" and „Lass … leuchten“. */
  ask: string;
  /** One true sentence or two about the borders on this map. */
  fact: string;
}

const from = (a: string, b: string): Pick<Region, "name" | "ask"> => ({ name: `From ${a} to ${b}`, ask: `everything from ${a} to ${b}` });
const von = (a: string, b: string): Pick<Region, "name" | "ask"> => ({ name: `Von ${a} bis ${b}`, ask: `alles von ${a} bis ${b}` });
const around = (country: string): Pick<Region, "name" | "ask"> => ({ name: `${country} and neighbours`, ask: `${country} and its neighbours` });
const mit = (country: string): Pick<Region, "name" | "ask"> => ({ name: `${country} und Nachbarn`, ask: `${country} und seine Nachbarn` });

/** Names and facts of the boards, by their id. */
export const REGIONS: Record<string, Record<Locale, Region>> = {
  benelux: {
    en: { ...around("Benelux"), fact: "Travel without border checks was agreed in 1985 in Schengen, a village where Luxembourg meets Germany and France." },
    de: { name: "Benelux und Nachbarn", ask: "Benelux und Nachbarn", fact: "Das Reisen ohne Grenzkontrollen wurde 1985 in Schengen vereinbart, wo Luxemburg an Deutschland und Frankreich grenzt." },
  },
  southwest: {
    en: { name: "South-west Europe", ask: "south-west Europe", fact: "Portugal has just one neighbour on land: Spain." },
    de: { name: "Südwesteuropa", ask: "Südwesteuropa", fact: "Portugal hat an Land nur einen einzigen Nachbarn: Spanien." },
  },
  baltic: {
    en: { ...from("Warsaw", "Tallinn"), fact: "Latvia is the only one of the three Baltic states that borders both of the others." },
    de: { ...von("Warschau", "Tallinn"), fact: "Von den drei baltischen Staaten grenzt nur Lettland an die beiden anderen." },
  },
  alps: {
    en: { name: "The Alpine countries", ask: "the Alpine countries", fact: "Eight countries share the Alps. Two of them, Liechtenstein and Monaco, are too small for a lamp." },
    de: { name: "Die Alpenländer", ask: "die Alpenländer", fact: "Acht Länder teilen sich die Alpen. Zwei davon, Liechtenstein und Monaco, sind zu klein für eine Lampe." },
  },
  czechia: {
    en: { ...from("Berlin", "Budapest"), fact: "Czechia has four neighbours: Germany, Poland, Slovakia and Austria. It does not touch Hungary." },
    de: { ...von("Berlin", "Budapest"), fact: "Tschechien hat vier Nachbarn: Deutschland, Polen, die Slowakei und Österreich. Ungarn berührt es nicht." },
  },
  slovenia: {
    en: { name: "Around Slovenia", ask: "the countries around Slovenia", fact: "Slovenia has four neighbours and a coast of not quite 50 kilometres." },
    de: { name: "Rund um Slowenien", ask: "die Länder rund um Slowenien", fact: "Slowenien hat vier Nachbarn und eine Küste von nicht ganz 50 Kilometern." },
  },
  balkans: {
    en: { ...from("Bucharest", "Athens"), fact: "North Macedonia is the only one of these six countries without a coast." },
    de: { ...von("Bukarest", "Athen"), fact: "Nordmazedonien hat als einziges dieser sechs Länder keine Küste." },
  },
  france: {
    en: { ...around("France"), fact: "France has eight neighbours in Europe. Two of them, Andorra and Monaco, are too small for a lamp." },
    de: { ...mit("Frankreich"), fact: "In Europa hat Frankreich acht Nachbarn. Zwei davon, Andorra und Monaco, sind zu klein für eine Lampe." },
  },
  austria: {
    en: { ...around("Austria"), fact: "Austria has eight neighbours. Only little Liechtenstein has no lamp here." },
    de: { ...mit("Österreich"), fact: "Österreich hat acht Nachbarn. Nur das kleine Liechtenstein hat hier keine Lampe." },
  },
  amber: {
    en: { ...from("the Baltic", "the Adriatic"), fact: "Four of these eight countries have no coast: Czechia, Slovakia, Austria and Hungary." },
    de: { name: "Von der Ostsee bis zur Adria", ask: "alles von der Ostsee bis zur Adria", fact: "Vier dieser acht Länder haben keine Küste: Tschechien, die Slowakei, Österreich und Ungarn." },
  },
  germany: {
    en: { ...around("Germany"), fact: "Germany has nine neighbours, and all nine are lit here." },
    de: { ...mit("Deutschland"), fact: "Deutschland hat neun Nachbarn, und hier leuchten alle neun." },
  },
  delta: {
    en: { ...from("Tallinn", "Bucharest"), fact: "Poland has seven neighbours. Five of them have a lamp here." },
    de: { ...von("Tallinn", "Bukarest"), fact: "Polen hat sieben Nachbarn. Fünf davon haben hier eine Lampe." },
  },
  heart: {
    en: { name: "The heart of Europe", ask: "the heart of Europe", fact: "Bratislava is the only capital in the world with land borders to two other countries: Austria and Hungary." },
    de: { name: "Das Herz Europas", ask: "das Herz Europas", fact: "Bratislava ist die einzige Hauptstadt der Welt mit Landgrenzen zu zwei anderen Ländern: Österreich und Ungarn." },
  },
  tallinn: {
    en: { ...from("Brussels", "Tallinn"), fact: "Belarus has five neighbours and no coast." },
    de: { ...von("Brüssel", "Tallinn"), fact: "Belarus hat fünf Nachbarn und keine Küste." },
  },
  benin: {
    en: { ...from("Accra", "Abuja"), fact: "Togo is a narrow country: its coast is only a little over 50 kilometres long." },
    de: { ...von("Accra", "Abuja"), fact: "Togo ist ein schmales Land: Seine Küste ist nur gut 50 Kilometer lang." },
  },
  guinea: {
    en: { ...around("Guinea"), fact: "Three countries in Africa have Guinea in their name. Only Guinea and Guinea-Bissau are neighbours." },
    de: { ...mit("Guinea"), fact: "Drei Länder Afrikas tragen Guinea im Namen. Nur Guinea und Guinea-Bissau sind Nachbarn." },
  },
  burkina: {
    en: { ...around("Burkina Faso"), fact: "Burkina Faso has six neighbours and no coast." },
    de: { ...mit("Burkina Faso"), fact: "Burkina Faso hat sechs Nachbarn und keine Küste." },
  },
  sahara: {
    en: { name: "Seven Saharan countries", ask: "seven countries of the Sahara", fact: "Algeria has been the largest country in Africa since 2011." },
    de: { name: "Sieben Länder der Sahara", ask: "sieben Länder der Sahara", fact: "Algerien ist seit 2011 das größte Land Afrikas." },
  },
  mali: {
    en: { ...around("Mali"), fact: "Mali has seven neighbours. Only one of them, Algeria, lies on the Mediterranean." },
    de: { ...mit("Mali"), fact: "Mali hat sieben Nachbarn. Nur einer davon, Algerien, liegt am Mittelmeer." },
  },
  niger: {
    en: { ...around("Niger"), fact: "Niger has seven neighbours. Two of them, Algeria and Libya, lie on the Mediterranean." },
    de: { ...mit("Niger"), fact: "Niger hat sieben Nachbarn. Zwei davon, Algerien und Libyen, liegen am Mittelmeer." },
  },
  westafrica: {
    en: { name: "West Africa", ask: "West Africa", fact: "Apart from its short coast, The Gambia is surrounded by Senegal. It is too narrow for a lamp." },
    de: { name: "Westafrika", ask: "Westafrika", fact: "Bis auf seine kurze Küste ist Gambia ganz von Senegal umgeben. Für eine Lampe ist es zu schmal." },
  },
  sahel: {
    en: { ...from("Tunis", "Conakry"), fact: "Tunisia has only two neighbours: Algeria and Libya." },
    de: { ...von("Tunis", "Conakry"), fact: "Tunesien hat nur zwei Nachbarn: Algerien und Libyen." },
  },
  dakar: {
    en: { ...from("Dakar", "Cotonou"), fact: "Ivory Coast has five neighbours: Liberia, Guinea, Mali, Burkina Faso and Ghana." },
    de: { ...von("Dakar", "Cotonou"), fact: "Côte d'Ivoire hat fünf Nachbarn: Liberia, Guinea, Mali, Burkina Faso und Ghana." },
  },
  greatlakes: {
    en: { name: "Africa's Great Lakes", ask: "Africa's Great Lakes", fact: "Three countries share Lake Victoria: Tanzania, Uganda and Kenya." },
    de: { name: "Afrikas Große Seen", ask: "Afrikas Große Seen", fact: "Drei Länder teilen sich den Victoriasee: Tansania, Uganda und Kenia." },
  },
  southafrica: {
    en: { name: "Southern Africa", ask: "southern Africa", fact: "Lesotho is completely surrounded by South Africa." },
    de: { name: "Das südliche Afrika", ask: "das südliche Afrika", fact: "Lesotho ist ganz von Südafrika umgeben." },
  },
  congobasin: {
    en: { name: "The Congo Basin", ask: "the Congo Basin", fact: "Two capitals face each other across the River Congo: Brazzaville and Kinshasa." },
    de: { name: "Das Kongobecken", ask: "das Kongobecken", fact: "Zwei Hauptstädte liegen sich am Kongo direkt gegenüber: Brazzaville und Kinshasa." },
  },
  southeastafrica: {
    en: { ...from("Lusaka", "Maseru"), fact: "Eswatini has only two neighbours: South Africa and Mozambique." },
    de: { ...von("Lusaka", "Maseru"), fact: "Eswatini hat nur zwei Nachbarn: Südafrika und Mosambik." },
  },
  cameroon: {
    en: { ...from("Lake Chad", "the Congo"), fact: "Four countries meet at Lake Chad: Nigeria, Niger, Chad and Cameroon." },
    de: { name: "Vom Tschadsee bis zum Kongo", ask: "alles vom Tschadsee bis zum Kongo", fact: "Am Tschadsee treffen vier Länder zusammen: Nigeria, Niger, Tschad und Kamerun." },
  },
  zambezi: {
    en: { ...from("Nairobi", "Luanda"), fact: "Victoria Falls lies right on the border between Zambia and Zimbabwe." },
    de: { ...von("Nairobi", "Luanda"), fact: "Die Victoriafälle liegen genau auf der Grenze zwischen Sambia und Simbabwe." },
  },
  cape: {
    en: { ...from("Kinshasa", "Cape Town"), fact: "Zambia has eight neighbours. Five of them have a lamp here." },
    de: { ...von("Kinshasa", "Kapstadt"), fact: "Sambia hat acht Nachbarn. Fünf davon haben hier eine Lampe." },
  },
  centralasia: {
    en: { name: "Central Asia", ask: "Central Asia", fact: "Uzbekistan has five neighbours, and none of them has access to the ocean." },
    de: { name: "Zentralasien", ask: "Zentralasien", fact: "Usbekistan hat fünf Nachbarn, und keiner davon hat Zugang zum Ozean." },
  },
  arabia: {
    en: { name: "The Arabian Peninsula", ask: "the Arabian Peninsula", fact: "Qatar has just one neighbour on land: Saudi Arabia." },
    de: { name: "Die Arabische Halbinsel", ask: "die Arabische Halbinsel", fact: "Katar hat an Land nur einen einzigen Nachbarn: Saudi-Arabien." },
  },
  mekong: {
    en: { name: "Mainland South-East Asia", ask: "mainland South-East Asia", fact: "Laos is the only country in South-East Asia without a coast." },
    de: { name: "Festland Südostasiens", ask: "das Festland Südostasiens", fact: "Laos ist das einzige Land Südostasiens ohne Küste." },
  },
  silkroad: {
    en: { name: "Along the Silk Road", ask: "seven countries on the Silk Road", fact: "Kazakhstan is the largest country in the world without access to the ocean." },
    de: { name: "An der Seidenstraße", ask: "sieben Länder an der Seidenstraße", fact: "Kasachstan ist das größte Land der Welt ohne Zugang zum Ozean." },
  },
  pamir: {
    en: { ...from("Ankara", "Dushanbe"), fact: "Iran has seven neighbours on land. Four of them have a lamp here." },
    de: { ...von("Ankara", "Duschanbe"), fact: "Iran hat an Land sieben Nachbarn. Vier davon haben hier eine Lampe." },
  },
  saudi: {
    en: { ...around("Saudi Arabia"), fact: "Saudi Arabia has seven neighbours on land, and all seven are lit here." },
    de: { ...mit("Saudi-Arabien"), fact: "Saudi-Arabien hat an Land sieben Nachbarn, und hier leuchten alle sieben." },
  },
  borneo: {
    en: { name: "South-East Asia", ask: "South-East Asia", fact: "Three countries share the island of Borneo: Indonesia, Malaysia and Brunei." },
    de: { name: "Südostasien", ask: "Südostasien", fact: "Drei Länder teilen sich die Insel Borneo: Indonesien, Malaysia und Brunei." },
  },
  tianshan: {
    en: { ...from("Baghdad", "Bishkek"), fact: "The names of all five neighbours of Uzbekistan end in -stan, just like its own." },
    de: { ...von("Bagdad", "Bischkek"), fact: "Alle fünf Nachbarn Usbekistans enden wie das Land selbst auf -stan." },
  },
  centralamerica: {
    en: { name: "Central America", ask: "Central America", fact: "El Salvador is the only one of these six countries without a Caribbean coast." },
    de: { name: "Zentralamerika", ask: "Zentralamerika", fact: "El Salvador hat als einziges dieser sechs Länder keine Küste an der Karibik." },
  },
  panamericana: {
    en: { ...from("Mexico", "Colombia"), fact: "No road crosses the border between Panama and Colombia: the Pan-American Highway breaks off at the Darién Gap." },
    de: { ...von("Mexiko", "Kolumbien"), fact: "Über die Grenze zwischen Panama und Kolumbien führt keine Straße: Im Darién ist die Panamericana unterbrochen." },
  },
  laplata: {
    en: { name: "The La Plata Basin", ask: "the La Plata Basin", fact: "Exactly these five countries share the La Plata Basin, whose rivers flow into the Río de la Plata." },
    de: { name: "Das La-Plata-Becken", ask: "das La-Plata-Becken", fact: "Genau diese fünf Länder teilen sich das Becken, dessen Flüsse in den Río de la Plata münden." },
  },
  colombia: {
    en: { ...around("Colombia"), fact: "Colombia is the only country in South America with coasts on both the Pacific and the Caribbean." },
    de: { ...mit("Kolumbien"), fact: "Kolumbien hat als einziges Land Südamerikas eine Küste am Pazifik und eine an der Karibik." },
  },
  peru: {
    en: { ...around("Peru"), fact: "The border between Peru and Bolivia runs right across Lake Titicaca." },
    de: { ...mit("Peru"), fact: "Die Grenze zwischen Peru und Bolivien verläuft mitten durch den Titicacasee." },
  },
  bolivia: {
    en: { ...around("Bolivia"), fact: "Bolivia has five neighbours, and all five are lit here." },
    de: { ...mit("Bolivien"), fact: "Bolivien hat fünf Nachbarn, und hier leuchten alle fünf." },
  },
  argentina: {
    en: { ...around("Argentina"), fact: "The border between Argentina and Chile is more than 5,000 kilometres long, one of the longest in the world." },
    de: { ...mit("Argentinien"), fact: "Die Grenze zwischen Argentinien und Chile ist über 5000 Kilometer lang, eine der längsten der Welt." },
  },
  andes: {
    en: { name: "The Andes", ask: "the Andes", fact: "The Andes run through exactly these seven countries." },
    de: { name: "Die Anden", ask: "die Anden", fact: "Die Anden ziehen sich durch genau diese sieben Länder." },
  },
  spanish: {
    en: { ...from("Caracas", "Montevideo"), fact: "Uruguay has only two neighbours: Argentina and Brazil." },
    de: { ...von("Caracas", "Montevideo"), fact: "Uruguay hat nur zwei Nachbarn: Argentinien und Brasilien." },
  },
  southamerica: {
    en: { name: "South America", ask: "South America", fact: "Brazil borders every country in South America except Chile and Ecuador." },
    de: { name: "Südamerika", ask: "Südamerika", fact: "Brasilien grenzt an alle Länder Südamerikas außer Chile und Ecuador." },
  },
};

import type { Locale } from "@/lib/types";

export type Text = Record<Locale, string>;

/** Cities people have heard of. `utc` is the clock in late December, in hours ahead of London; a test compares it with the time zones of the runtime. */
export interface City { en: string; de: string; cca3: string; lat: number; lng: number; utc: number }
const city = (en: string, de: string, cca3: string, lat: number, lng: number, utc: number): City => ({ en, de, cca3, lat, lng, utc });

export const CITIES: readonly City[] = [
  city("Reykjavik", "Reykjavík", "ISL", 64.15, -21.94, 0), city("London", "London", "GBR", 51.51, -0.13, 0), city("Dublin", "Dublin", "IRL", 53.35, -6.26, 0),
  city("Lisbon", "Lissabon", "PRT", 38.72, -9.14, 0), city("Madrid", "Madrid", "ESP", 40.42, -3.7, 1), city("Paris", "Paris", "FRA", 48.86, 2.35, 1),
  city("Rome", "Rom", "ITA", 41.9, 12.5, 1), city("Berlin", "Berlin", "DEU", 52.52, 13.4, 1), city("Vienna", "Wien", "AUT", 48.21, 16.37, 1),
  city("Warsaw", "Warschau", "POL", 52.23, 21.01, 1), city("Stockholm", "Stockholm", "SWE", 59.33, 18.07, 1), city("Oslo", "Oslo", "NOR", 59.91, 10.75, 1),
  city("Copenhagen", "Kopenhagen", "DNK", 55.68, 12.57, 1), city("Helsinki", "Helsinki", "FIN", 60.17, 24.94, 2), city("Athens", "Athen", "GRC", 37.98, 23.73, 2),
  city("Bucharest", "Bukarest", "ROU", 44.43, 26.1, 2), city("Budapest", "Budapest", "HUN", 47.5, 19.04, 1), city("Istanbul", "Istanbul", "TUR", 41.01, 28.98, 3),
  city("Cairo", "Kairo", "EGY", 30.04, 31.24, 2), city("Tunis", "Tunis", "TUN", 36.8, 10.18, 1), city("Algiers", "Algier", "DZA", 36.75, 3.06, 1),
  city("Dakar", "Dakar", "SEN", 14.69, -17.45, 0), city("Lagos", "Lagos", "NGA", 6.52, 3.38, 1), city("Addis Ababa", "Addis Abeba", "ETH", 9.03, 38.74, 3),
  city("Nairobi", "Nairobi", "KEN", -1.29, 36.82, 3), city("Johannesburg", "Johannesburg", "ZAF", -26.2, 28.05, 2), city("Cape Town", "Kapstadt", "ZAF", -33.92, 18.42, 2),
  city("Riyadh", "Riad", "SAU", 24.71, 46.68, 3), city("Baghdad", "Bagdad", "IRQ", 33.31, 44.37, 3), city("Dubai", "Dubai", "ARE", 25.2, 55.27, 4),
  city("Tehran", "Teheran", "IRN", 35.69, 51.39, 3.5), city("Mumbai", "Mumbai", "IND", 19.08, 72.88, 5.5), city("New Delhi", "Neu-Delhi", "IND", 28.61, 77.21, 5.5),
  city("Dhaka", "Dhaka", "BGD", 23.81, 90.41, 6), city("Bangkok", "Bangkok", "THA", 13.76, 100.5, 7), city("Jakarta", "Jakarta", "IDN", -6.21, 106.85, 7),
  city("Singapore", "Singapur", "SGP", 1.35, 103.82, 8), city("Manila", "Manila", "PHL", 14.6, 120.98, 8), city("Beijing", "Peking", "CHN", 39.9, 116.41, 8),
  city("Seoul", "Seoul", "KOR", 37.57, 126.98, 9), city("Tokyo", "Tokio", "JPN", 35.68, 139.69, 9), city("Sydney", "Sydney", "AUS", -33.87, 151.21, 11),
  city("Auckland", "Auckland", "NZL", -36.85, 174.76, 13), city("Honolulu", "Honolulu", "USA", 21.31, -157.86, -10), city("Anchorage", "Anchorage", "USA", 61.22, -149.9, -9),
  city("Los Angeles", "Los Angeles", "USA", 34.05, -118.24, -8), city("Denver", "Denver", "USA", 39.74, -104.99, -7), city("Mexico City", "Mexiko-Stadt", "MEX", 19.43, -99.13, -6),
  city("Chicago", "Chicago", "USA", 41.88, -87.63, -6), city("New York", "New York", "USA", 40.71, -74.01, -5), city("Montreal", "Montreal", "CAN", 45.5, -73.57, -5),
  city("Havana", "Havanna", "CUB", 23.11, -82.37, -5), city("Bogotá", "Bogotá", "COL", 4.71, -74.07, -5), city("Lima", "Lima", "PER", -12.05, -77.04, -5),
  city("Santiago", "Santiago de Chile", "CHL", -33.45, -70.67, -3), city("Buenos Aires", "Buenos Aires", "ARG", -34.6, -58.38, -3), city("Rio de Janeiro", "Rio de Janeiro", "BRA", -22.91, -43.17, -3),
];

/** Merry Christmas, as it is written on cards. `not`: countries where the same words are used. */
export interface Greeting { text: string; lang: string; cca3: string; language: Text; not?: string[] }
export const GREETINGS: readonly Greeting[] = [
  { text: "God jul", lang: "sv", cca3: "SWE", language: { en: "Swedish", de: "Schwedisch" }, not: ["NOR", "DNK", "FIN"] },
  { text: "Gleðileg jól", lang: "is", cca3: "ISL", language: { en: "Icelandic", de: "Isländisch" } },
  { text: "Hyvää joulua", lang: "fi", cca3: "FIN", language: { en: "Finnish", de: "Finnisch" } },
  { text: "Häid jõule", lang: "et", cca3: "EST", language: { en: "Estonian", de: "Estnisch" } },
  { text: "Priecīgus Ziemassvētkus", lang: "lv", cca3: "LVA", language: { en: "Latvian", de: "Lettisch" } },
  { text: "Linksmų Kalėdų", lang: "lt", cca3: "LTU", language: { en: "Lithuanian", de: "Litauisch" } },
  { text: "Wesołych Świąt", lang: "pl", cca3: "POL", language: { en: "Polish", de: "Polnisch" } },
  { text: "Boldog karácsonyt", lang: "hu", cca3: "HUN", language: { en: "Hungarian", de: "Ungarisch" }, not: ["SVK", "ROU", "SRB"] },
  { text: "Vesel božič", lang: "sl", cca3: "SVN", language: { en: "Slovene", de: "Slowenisch" } },
  { text: "Crăciun fericit", lang: "ro", cca3: "ROU", language: { en: "Romanian", de: "Rumänisch" }, not: ["MDA"] },
  { text: "Vrolijk kerstfeest", lang: "nl", cca3: "NLD", language: { en: "Dutch", de: "Niederländisch" }, not: ["BEL"] },
  { text: "Feliz Natal", lang: "pt", cca3: "PRT", language: { en: "Portuguese", de: "Portugiesisch" }, not: ["BRA"] },
  { text: "Καλά Χριστούγεννα", lang: "el", cca3: "GRC", language: { en: "Greek", de: "Griechisch" }, not: ["CYP"] },
  { text: "Nollaig shona", lang: "ga", cca3: "IRL", language: { en: "Irish", de: "Irisch" }, not: ["GBR"] },
  { text: "Maligayang Pasko", lang: "fil", cca3: "PHL", language: { en: "Filipino", de: "Filipino" } },
  { text: "メリークリスマス", lang: "ja", cca3: "JPN", language: { en: "Japanese", de: "Japanisch" } },
  { text: "Geseënde Kersfees", lang: "af", cca3: "ZAF", language: { en: "Afrikaans", de: "Afrikaans" }, not: ["NAM", "BWA"] },
];

/** Places that owe Christmas their name or their fame. */
export interface FestivePlace { name: Text; cca3: string; ask: Text; fact: Text; among: string[] }
export const PLACES: readonly FestivePlace[] = [
  { name: { en: "Natal", de: "Natal" }, cca3: "BRA", among: ["PRT", "AGO", "ESP", "ARG"], ask: { en: "In which country is the city of Natal? Its name means Christmas.", de: "In welchem Land liegt die Stadt Natal? Ihr Name heißt „Weihnachten“." }, fact: { en: "Natal was founded on Christmas Day 1599. That is where the name comes from.", de: "Natal wurde am 25. Dezember 1599 gegründet. Daher kommt der Name." } },
  { name: { en: "Kiritimati", de: "Kiritimati" }, cca3: "KIR", among: ["PHL", "MDG", "IDN", "JAM"], ask: { en: "Kiritimati is pronounced “Kirismas”. Which country does the island belong to?", de: "Kiritimati spricht man „Kirismas“. Zu welchem Land gehört die Insel?" }, fact: { en: "James Cook landed there on Christmas Eve 1777 and called it Christmas Island. Kiritimati is that name in the language of Kiribati.", de: "James Cook landete dort an Heiligabend 1777 und nannte sie Weihnachtsinsel. Kiritimati ist dieser Name in der Sprache Kiribatis." } },
  { name: { en: "Christmas Island", de: "Weihnachtsinsel" }, cca3: "AUS", among: ["IDN", "GBR", "MYS", "NZL"], ask: { en: "Christmas Island lies in the Indian Ocean. Which country does it belong to?", de: "Die Weihnachtsinsel liegt im Indischen Ozean. Zu welchem Land gehört sie?" }, fact: { en: "An English captain sailed past it on Christmas Day 1643 and named it after the day.", de: "Ein englischer Kapitän segelte am 25. Dezember 1643 an ihr vorbei und benannte sie nach dem Tag." } },
  { name: { en: "La Navidad", de: "La Navidad" }, cca3: "HTI", among: ["CUB", "MEX", "PAN", "JAM"], ask: { en: "At Christmas 1492 Columbus had a fort built from his stranded ship: La Navidad. In which country of today?", de: "An Weihnachten 1492 ließ Kolumbus aus seinem gestrandeten Schiff ein Fort bauen: La Navidad. In welchem heutigen Land?" }, fact: { en: "The Santa María ran aground on the north coast of Haiti. Nobody has found the exact place so far.", de: "Die Santa María lief an der Nordküste Haitis auf Grund. Die genaue Stelle hat bis heute niemand gefunden." } },
  { name: { en: "Oberndorf", de: "Oberndorf" }, cca3: "AUT", among: ["DEU", "CHE", "ITA", "CZE"], ask: { en: "“Silent Night” was heard for the first time in Oberndorf in 1818. In which country?", de: "In Oberndorf erklang 1818 zum ersten Mal „Stille Nacht“. In welchem Land?" }, fact: { en: "Oberndorf lies near Salzburg. A chapel stands today where the church used to be.", de: "Oberndorf liegt bei Salzburg. Wo damals die Kirche stand, steht heute eine Kapelle." } },
  { name: { en: "H0H 0H0", de: "H0H 0H0" }, cca3: "CAN", among: ["USA", "FIN", "NOR", "GBR"], ask: { en: "H0H 0H0 is the postcode of Santa Claus. Which country’s post delivers there?", de: "H0H 0H0 ist die Postleitzahl des Weihnachtsmanns. Die Post welches Landes liefert dorthin?" }, fact: { en: "Canada Post answers every letter that reaches Santa in time. Postcodes in Canada mix letters and digits.", de: "Die kanadische Post beantwortet die Briefe an den Weihnachtsmann. Kanadas Postleitzahlen mischen Buchstaben und Ziffern." } },
  { name: { en: "Myra", de: "Myra" }, cca3: "TUR", among: ["GRC", "ITA", "EGY", "BGR"], ask: { en: "Saint Nicholas was bishop of Myra. In which country is that place today?", de: "Der heilige Nikolaus war Bischof von Myra. In welchem Land liegt der Ort heute?" }, fact: { en: "Myra is called Demre today and lies on the south coast of Turkey.", de: "Myra heißt heute Demre und liegt an der Südküste der Türkei." } },
  { name: { en: "San Fernando", de: "San Fernando" }, cca3: "PHL", among: ["ESP", "MEX", "PER", "GTM"], ask: { en: "San Fernando is known for lanterns as tall as a house. Which country calls it its Christmas capital?", de: "San Fernando ist für haushohe Laternen bekannt. In welchem Land gilt es als Weihnachtshauptstadt?" }, fact: { en: "Neighbourhoods compete there every December with giant lanterns full of lights.", de: "Jedes Jahr im Dezember treten dort Stadtviertel mit riesigen Laternen voller Lichter gegeneinander an." } },
  { name: { en: "Rovaniemi", de: "Rovaniemi" }, cca3: "FIN", among: ["SWE", "NOR", "ISL", "EST"], ask: { en: "Rovaniemi calls itself the home town of Santa Claus. In which country?", de: "Rovaniemi nennt sich Heimatstadt des Weihnachtsmanns. In welchem Land?" }, fact: { en: "Rovaniemi is the capital of Lapland, right at the Arctic Circle.", de: "Rovaniemi ist die Hauptstadt Lapplands und liegt direkt am Polarkreis." } },
  { name: { en: "Santa Claus", de: "Santa Claus" }, cca3: "USA", among: ["CAN", "AUS", "IRL", "MEX"], ask: { en: "There is a town called Santa Claus, and it answers children’s letters. In which country?", de: "Es gibt einen Ort namens Santa Claus, und er beantwortet Kinderbriefe. In welchem Land?" }, fact: { en: "Santa Claus is in Indiana. The place needed a new name for its post office in 1856.", de: "Santa Claus liegt in Indiana. Der Ort brauchte 1856 einen neuen Namen für sein Postamt." } },
  { name: { en: "Dresden", de: "Dresden" }, cca3: "DEU", among: ["AUT", "FRA", "CZE", "CHE"], ask: { en: "The Striezelmarkt has been known since 1434 and is one of the oldest Christmas markets. In which country?", de: "Den Striezelmarkt gibt es seit 1434, er zählt zu den ältesten Weihnachtsmärkten. In welchem Land?" }, fact: { en: "It takes place in Dresden. Striezel is an old word for the Christmas stollen.", de: "Er findet in Dresden statt. „Striezel“ ist ein altes Wort für den Christstollen." } },
];

/** Flags whose stars can be counted, and what they stand for. */
export const STAR_FLAGS: readonly { cca3: string; stars: number; fact: Text }[] = [
  { cca3: "STP", stars: 2, fact: { en: "One star for each of the two main islands, São Tomé and Príncipe.", de: "Ein Stern für jede der beiden Hauptinseln, São Tomé und Príncipe." } },
  { cca3: "PHL", stars: 3, fact: { en: "The three stars stand for the three large island groups.", de: "Die drei Sterne stehen für die drei großen Inselgruppen." } },
  { cca3: "NZL", stars: 4, fact: { en: "The four stars are the Southern Cross.", de: "Die vier Sterne sind das Kreuz des Südens." } },
  { cca3: "FSM", stars: 4, fact: { en: "One star for each of the four states of the federation.", de: "Ein Stern für jeden der vier Bundesstaaten." } },
  { cca3: "WSM", stars: 5, fact: { en: "The five stars are the Southern Cross.", de: "Die fünf Sterne sind das Kreuz des Südens." } },
  { cca3: "HND", stars: 5, fact: { en: "The five stars recall the five countries of a former federation in Central America.", de: "Die fünf Sterne erinnern an die fünf Länder einer früheren Föderation in Mittelamerika." } },
  { cca3: "SGP", stars: 5, fact: { en: "The five stars stand for democracy, peace, progress, justice and equality.", de: "Die fünf Sterne stehen für Demokratie, Frieden, Fortschritt, Gerechtigkeit und Gleichheit." } },
  { cca3: "AUS", stars: 6, fact: { en: "Five stars are the Southern Cross, the large one stands for the states and territories.", de: "Fünf Sterne sind das Kreuz des Südens, der große steht für die Bundesstaaten und Territorien." } },
  { cca3: "GRD", stars: 7, fact: { en: "Six stars are on the red border and one is in the middle.", de: "Sechs Sterne sind auf dem roten Rand, einer in der Mitte." } },
  { cca3: "VEN", stars: 8, fact: { en: "Seven stars stand for the provinces that declared independence in 1811. The eighth was added in 2006.", de: "Sieben Sterne stehen für die Provinzen, die 1811 ihre Unabhängigkeit erklärten. Der achte kam 2006 dazu." } },
  { cca3: "TUV", stars: 9, fact: { en: "The nine stars are arranged like the nine islands of the country.", de: "Die neun Sterne liegen so wie die neun Inseln des Landes." } },
  { cca3: "CPV", stars: 10, fact: { en: "One star for each of the ten main islands.", de: "Ein Stern für jede der zehn Hauptinseln." } },
  { cca3: "DMA", stars: 10, fact: { en: "One star for each of the ten parishes, around a parrot that lives only on this island.", de: "Ein Stern für jeden der zehn Bezirke, rund um einen Papagei, den es nur auf dieser Insel gibt." } },
  { cca3: "UZB", stars: 12, fact: { en: "The twelve stars stand for the provinces and recall the old calendar.", de: "Die zwölf Sterne stehen für die Provinzen und erinnern an den alten Kalender." } },
];

/** Wool. Names are spoken by screen readers, so that nobody has to see the colour. */
export const WOOL = {
  red: { hex: "#cf2436", en: "Red", de: "Rot" }, white: { hex: "#fbf7ee", en: "White", de: "Weiß" }, blue: { hex: "#1f55a5", en: "Blue", de: "Blau" },
  green: { hex: "#1f8a4c", en: "Green", de: "Grün" }, yellow: { hex: "#f6c62f", en: "Yellow", de: "Gelb" }, black: { hex: "#26222b", en: "Black", de: "Schwarz" }, orange: { hex: "#f08a2c", en: "Orange", de: "Orange" },
} as const;
export type Wool = keyof typeof WOOL;

/** Flags with three plain stripes, from the top down or from the left. */
export const SCARVES: readonly { cca3: string; upright: boolean; stripes: readonly [Wool, Wool, Wool] }[] = [
  { cca3: "DEU", upright: false, stripes: ["black", "red", "yellow"] }, { cca3: "NLD", upright: false, stripes: ["red", "white", "blue"] },
  { cca3: "HUN", upright: false, stripes: ["red", "white", "green"] }, { cca3: "BGR", upright: false, stripes: ["white", "green", "red"] },
  { cca3: "EST", upright: false, stripes: ["blue", "black", "white"] }, { cca3: "LTU", upright: false, stripes: ["yellow", "green", "red"] },
  { cca3: "ARM", upright: false, stripes: ["red", "blue", "orange"] }, { cca3: "GAB", upright: false, stripes: ["green", "yellow", "blue"] },
  { cca3: "SLE", upright: false, stripes: ["green", "white", "blue"] }, { cca3: "BOL", upright: false, stripes: ["red", "yellow", "green"] },
  { cca3: "AUT", upright: false, stripes: ["red", "white", "red"] },
  { cca3: "FRA", upright: true, stripes: ["blue", "white", "red"] }, { cca3: "ITA", upright: true, stripes: ["green", "white", "red"] },
  { cca3: "IRL", upright: true, stripes: ["green", "white", "orange"] }, { cca3: "BEL", upright: true, stripes: ["black", "yellow", "red"] },
  { cca3: "ROU", upright: true, stripes: ["blue", "yellow", "red"] }, { cca3: "NGA", upright: true, stripes: ["green", "white", "green"] },
  { cca3: "PER", upright: true, stripes: ["red", "white", "red"] }, { cca3: "CIV", upright: true, stripes: ["orange", "white", "green"] },
  { cca3: "GIN", upright: true, stripes: ["red", "yellow", "green"] }, { cca3: "MLI", upright: true, stripes: ["green", "yellow", "red"] },
];

/** Capitals that only appear on the maps, with their places. */
const place = (en: string, de: string, cca3: string, lat: number, lng: number): City => city(en, de, cca3, lat, lng, NaN);
const MORE: readonly City[] = [
  place("Caracas", "Caracas", "VEN", 10.49, -66.88), place("Quito", "Quito", "ECU", -0.18, -78.47), place("Asunción", "Asunción", "PRY", -25.28, -57.63), place("Montevideo", "Montevideo", "URY", -34.9, -56.16), place("Brasília", "Brasília", "BRA", -15.79, -47.88),
  place("Hanoi", "Hanoi", "VNM", 21.03, 105.85), place("Phnom Penh", "Phnom Penh", "KHM", 11.56, 104.92), place("Vientiane", "Vientiane", "LAO", 17.97, 102.6), place("Kuala Lumpur", "Kuala Lumpur", "MYS", 3.14, 101.69),
  place("Accra", "Accra", "GHA", 5.6, -0.19), place("Luanda", "Luanda", "AGO", -8.84, 13.23), place("Lusaka", "Lusaka", "ZMB", -15.39, 28.32), place("Harare", "Harare", "ZWE", -17.83, 31.05), place("Maputo", "Maputo", "MOZ", -25.97, 32.57),
  place("Windhoek", "Windhuk", "NAM", -22.56, 17.08), place("Antananarivo", "Antananarivo", "MDG", -18.88, 47.51), place("Kinshasa", "Kinshasa", "COD", -4.32, 15.31), place("Kampala", "Kampala", "UGA", 0.35, 32.58),
  place("Muscat", "Maskat", "OMN", 23.59, 58.41), place("Doha", "Doha", "QAT", 25.29, 51.53), place("Kuwait City", "Kuwait-Stadt", "KWT", 29.38, 47.98), place("Beirut", "Beirut", "LBN", 33.89, 35.5), place("Tripoli", "Tripolis", "LBY", 32.89, 13.19),
  place("Ankara", "Ankara", "TUR", 39.93, 32.86), place("Sofia", "Sofia", "BGR", 42.7, 23.32), place("Amman", "Amman", "JOR", 31.95, 35.93),
];
const byName = new Map([...CITIES, ...MORE].map((entry) => [entry.en, entry]));

/** Pieces of the map for the starry sky and the parcel: west, south, east, north, and the cities on them. */
export type Frame = readonly [west: number, south: number, east: number, north: number];
export const SKIES: readonly { frame: Frame; cities: City[] }[] = ([
  [[-12, 35, 32, 62], "London|Dublin|Lisbon|Madrid|Paris|Rome|Berlin|Vienna|Warsaw|Stockholm|Oslo|Copenhagen|Helsinki|Athens|Bucharest|Budapest"],
  [[-2, 10, 62, 43], "Tunis|Tripoli|Cairo|Riyadh|Baghdad|Dubai|Tehran|Beirut|Muscat|Kuwait City|Ankara|Athens"],
  [[8, -36, 54, 14], "Nairobi|Addis Ababa|Luanda|Lusaka|Harare|Maputo|Windhoek|Antananarivo|Kinshasa|Kampala|Cape Town|Johannesburg"],
  [[-84, -42, -32, 14], "Bogotá|Lima|Santiago|Buenos Aires|Rio de Janeiro|Caracas|Quito|Asunción|Montevideo|Brasília"],
  [[92, -10, 146, 42], "Bangkok|Jakarta|Singapore|Manila|Beijing|Seoul|Tokyo|Hanoi|Phnom Penh|Vientiane"],
] as [Frame, string][]).map(([frame, names]) => ({ frame, cities: names.split("|").map((name) => byName.get(name)!) }));

/** Countries a sleigh can cross one after the other, and the piece of the map they are on. */
export const TRAILS: readonly { frame: Frame; lands: string[] }[] = ([
  [[-10, 36, 31, 60], "PRT ESP FRA BEL NLD DEU CHE ITA AUT CZE POL SVK HUN SVN HRV ROU BGR GRC DNK LTU LVA EST"],
  [[-82, -56, -34, 13], "COL ECU PER BOL CHL ARG PRY URY BRA VEN"],
  [[-18, 3, 25, 28], "SEN MLI GIN CIV BFA GHA TGO BEN NER NGA CMR TCD LBY TUN"],
  [[9, -36, 43, 6], "KEN TZA UGA ZMB MOZ ZWE BWA NAM ZAF AGO MWI COD"],
] as [Frame, string][]).map(([frame, lands]) => ({ frame, lands: lands.split(" ") }));

/** Neighbours can be counted here without a dispute, a tiny strip or a border overseas. */
export const CANDLE_LANDS = "NOR SWE FIN DEU AUT CHE CZE SVK POL HUN BEL LUX ROU GRC TUR ARG CHL PER BOL PRY URY COL ECU VEN MEX GTM HND CRI PAN LBY TUN NER MLI TCD NGA GHA KEN TZA UGA ZMB MOZ ZAF THA LAO VNM KHM MNG SAU OMN IRQ EST LTU SVN HRV".split(" ");

/** Flags that stay recognisable when only their middle fits on a glass ball. */
export const BAUBLE_FLAGS = "BRA CAN JPN KOR GBR CHE SWE FIN NOR JAM ZAF KEN MEX ARG IND LBN ALB MKD KAZ BGD PNG TTO GUY TUR VNM MAR SOM LAO GEO KGZ KHM LKA BTN UGA HRV MDA AND EGY".split(" ");

/** Flags of which every sixth looks different, so that a mixed-up one has only one solution. */
export const PUZZLE_FLAGS = "BRA ZAF MEX PNG TTO GUY BIH TZA NAM COD MHL KNA SLB TLS KAZ ALB GRD VUT COM SYC BTN LKA MOZ ZWE KEN UGA ECU BLZ AUS NZL PRT AND ATG".split(" ");

/** Drawn on maps and as biscuits only where nobody will quarrel over the outline. */
export const NO_OUTLINE = new Set("ISR PSE TWN RUS UKR IND PAK CHN MAR ESH SRB CYP SDN SSD SOM PRK KOR AFG SYR GEO AZE ARM MDA GUY VEN".split(" "));

/** Regions on the edge of two continents would make the odd one out unfair. */
export const BETWEEN = new Set("RUS TUR EGY KAZ GEO ARM AZE CYP IDN PNG TLS USA".split(" "));

/** Names that are spoken with an article, as the subject of a sentence. */
export const ARTICLES: Record<string, Partial<Text>> = {
  CHE: { de: "die Schweiz" }, TUR: { de: "die Türkei" }, UKR: { de: "die Ukraine" }, SVK: { de: "die Slowakei" }, MNG: { de: "die Mongolei" },
  IRQ: { de: "der Irak" }, IRN: { de: "der Iran" }, YEM: { de: "der Jemen" }, LBN: { de: "der Libanon" }, SDN: { de: "der Sudan" }, SSD: { de: "der Südsudan" }, TCD: { de: "der Tschad" }, NER: { de: "der Niger" }, SEN: { de: "der Senegal" }, VAT: { de: "der Vatikan" },
  GBR: { en: "the United Kingdom", de: "das Vereinigte Königreich" }, USA: { en: "the United States", de: "die Vereinigten Staaten" }, ARE: { en: "the United Arab Emirates", de: "die Vereinigten Arabischen Emirate" },
  NLD: { en: "the Netherlands", de: "die Niederlande" }, PHL: { en: "the Philippines", de: "die Philippinen" }, DOM: { en: "the Dominican Republic", de: "die Dominikanische Republik" },
  CAF: { en: "the Central African Republic", de: "die Zentralafrikanische Republik" }, COD: { en: "the DR Congo", de: "die Demokratische Republik Kongo" }, COG: { en: "the Republic of the Congo", de: "die Republik Kongo" },
  MDV: { en: "the Maldives", de: "die Malediven" }, SYC: { en: "the Seychelles", de: "die Seychellen" }, BHS: { en: "the Bahamas", de: "die Bahamas" }, SLB: { en: "the Solomon Islands", de: "die Salomonen" }, MHL: { en: "the Marshall Islands", de: "die Marshallinseln" }, COM: { en: "the Comoros", de: "die Komoren" }, GMB: { en: "the Gambia" },
};

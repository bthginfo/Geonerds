import type { GhostEntry } from "./ghosts";

export const HARD_GHOSTS: readonly GhostEntry[] = [
  {
    id: "ubangi-shari", region: "central-africa", today: ["CAF"], ask: "name",
    en: { name: "Ubangi-Shari", years: "1903 to 1958", story: "I was named after two rivers. In 1958 I became the Central African Republic." },
    de: { name: "Ubangi-Schari", years: "1903 bis 1958", story: "Ich hieß nach zwei Flüssen. 1958 wurde aus mir die Zentralafrikanische Republik." },
  },
  {
    id: "afars-and-issas", region: "east-africa", today: ["DJI"], ask: "name",
    en: { name: "Territory of the Afars and the Issas", as: "the Territory of the Afars and the Issas", years: "1967 to 1977", story: "I was named after two peoples. Since 1977 I have been Djibouti, like my capital." },
    de: { name: "Territorium der Afar und Issa", as: "das Territorium der Afar und Issa", years: "1967 bis 1977", story: "Ich hieß nach zwei Völkern. Seit 1977 heiße ich Dschibuti, wie meine Hauptstadt." },
  },
  {
    id: "middle-congo", region: "central-africa", today: ["COG"], ask: "name", spot: { at: [15.27, -4.27], en: "Brazzaville", de: "Brazzaville" },
    en: { name: "Middle Congo", years: "1903 to 1958", story: "My city Brazzaville looks across the river at Kinshasa, the capital of the other Congo." },
    de: { name: "Mittelkongo", years: "1903 bis 1958", story: "Meine Stadt Brazzaville liegt direkt gegenüber von Kinshasa, der Hauptstadt des anderen Kongo." },
  },
  {
    id: "gilbert-and-ellice", region: "pacific", today: ["KIR", "TUV"], ask: "name", we: true, sheet: true,
    en: { name: "Gilbert and Ellice Islands", as: "the Gilbert and Ellice Islands", years: "Until 1976", story: "Kiribati is how people there say “Gilberts”. The Ellice Islands became Tuvalu." },
    de: { name: "Gilbert- und Elliceinseln", as: "die Gilbert- und Elliceinseln", years: "Bis 1976", story: "Kiribati heißt „Gilberts“, so wie man es dort ausspricht. Die Elliceinseln wurden Tuvalu." },
  },
  {
    id: "east-africa-protectorate", region: "east-africa", today: ["KEN"], ask: "name",
    en: { name: "East Africa Protectorate", as: "the East Africa Protectorate", years: "1895 to 1920", story: "In 1920 I was given the name of my highest mountain, Mount Kenya." },
    de: { name: "Protektorat Ostafrika", as: "das Protektorat Ostafrika", years: "1895 bis 1920", story: "1920 bekam ich den Namen meines höchsten Berges, des Mount Kenya." },
  },
  {
    id: "arab-federation", region: "levant", today: ["IRQ", "JOR"], ask: "name",
    en: { name: "Arab Federation", as: "the Arab Federation", years: "1958", story: "Two kings, who were cousins, joined up in February 1958. By the summer it was all over." },
    de: { name: "Arabische Föderation", as: "die Arabische Föderation", years: "1958", story: "Zwei Könige, beide Cousins, taten sich im Februar 1958 zusammen. Im Sommer war schon alles vorbei." },
  },
  {
    id: "eastern-rumelia", region: "balkans", today: ["BGR"], ask: "place", spot: { at: [24.75, 42.14], en: "Plovdiv", de: "Plowdiw" },
    en: { name: "Eastern Rumelia", years: "1878 to 1885", story: "On 6 September 1885 I united with Bulgaria. The day is a public holiday there." },
    de: { name: "Ostrumelien", years: "1878 bis 1885", story: "Am 6. September 1885 vereinigte ich mich mit Bulgarien. Der Tag ist dort ein Feiertag." },
  },
  {
    id: "livonia", region: "baltic", today: ["EST", "LVA"], ask: "name",
    en: { name: "Livonia", years: "1207 to 1561", story: "I was named after the Livs, a small people by the Baltic Sea." },
    de: { name: "Livland", years: "1207 bis 1561", story: "Ich hieß nach den Liven, einem kleinen Volk an der Ostsee." },
  },
  {
    id: "lan-xang", region: "indochina", today: ["LAO"], ask: "capital", spot: { at: [102.14, 19.89], en: "Luang Prabang", de: "Luang Prabang" },
    en: { name: "Lan Xang", years: "Until 1707", story: "My name means a million elephants. My first capital was Luang Prabang." },
    de: { name: "Lan Xang", years: "Bis 1707", story: "Mein Name bedeutet: eine Million Elefanten. Meine erste Hauptstadt war Luang Prabang." },
  },
  {
    id: "lydia", region: "anatolia", today: ["TUR"], ask: "capital", spot: { at: [28.04, 38.49], en: "Sardis", de: "Sardes" },
    en: { name: "Lydia", years: "Until 546 BC", story: "Some of the first coins in the world were made here. My last king was Croesus." },
    de: { name: "Lydien", years: "Bis 546 v. Chr.", story: "Bei mir wurden einige der ersten Münzen der Welt geprägt. Mein letzter König war Krösus." },
  },
  {
    id: "kush", region: "nile", today: ["SDN"], ask: "capital", spot: { at: [33.75, 16.94], en: "Meroë", de: "Meroë" },
    en: { name: "Kingdom of Kush", as: "the Kingdom of Kush", years: "Until the 4th century", story: "My kings built many pyramids. Sudan has more of them than Egypt." },
    de: { name: "Reich von Kusch", as: "das Reich von Kusch", years: "Bis ins 4. Jahrhundert", story: "Meine Könige bauten viele Pyramiden. Im Sudan stehen mehr davon als in Ägypten." },
  },
  {
    id: "saar", region: "central-europe", today: ["DEU"], ask: "place", spot: { at: [6.99, 49.24], en: "Saarbrücken", de: "Saarbrücken" },
    en: { name: "Saar Protectorate", as: "the Saar Protectorate", years: "1947 to 1956", story: "I had a football team of my own. In 1954 it played Germany for a place at the World Cup." },
    de: { name: "Saarstaat", as: "der Saarstaat", years: "1947 bis 1956", story: "Ich hatte eine eigene Fußballmannschaft. 1954 spielte sie gegen Deutschland um einen Platz bei der WM." },
  },
  {
    id: "ragusa", region: "balkans", today: ["HRV"], ask: "place", spot: { at: [18.11, 42.64], en: "Ragusa", de: "Ragusa" },
    en: { name: "Republic of Ragusa", as: "the Republic of Ragusa", years: "1358 to 1808", ask: "Where was my city?", story: "My city is called Dubrovnik today. Its thick walls are still standing." },
    de: { name: "Republik Ragusa", as: "die Republik Ragusa", years: "1358 bis 1808", ask: "Wo lag meine Stadt?", story: "Meine Stadt heißt heute Dubrovnik. Ihre dicken Mauern stehen noch." },
  },
  {
    id: "vijayanagara", region: "south-asia", today: ["IND"], ask: "capital", spot: { at: [76.46, 15.34], en: "Hampi", de: "Hampi" },
    en: { name: "Vijayanagara", years: "14th to 17th century", story: "My name means city of victory. Its ruins lie by the village of Hampi." },
    de: { name: "Vijayanagara", years: "14. bis 17. Jahrhundert", story: "Mein Name bedeutet: Stadt des Sieges. Ihre Ruinen liegen beim Dorf Hampi." },
  },
  {
    id: "saba", region: "arabia", today: ["YEM"], ask: "capital", spot: { at: [45.33, 15.42], en: "Marib", de: "Marib" },
    en: { name: "Saba", years: "Around 2,700 years ago", story: "My great dam at Marib watered the fields for more than a thousand years." },
    de: { name: "Saba", years: "Vor rund 2700 Jahren", story: "Mein großer Damm bei Marib bewässerte die Felder mehr als tausend Jahre lang." },
  },
  {
    id: "dilmun", region: "arabia", today: ["BHR"], ask: "capital",
    en: { name: "Dilmun", years: "Around 4,000 years ago", story: "Merchants stopped here on their way between Mesopotamia and the Indus Valley." },
    de: { name: "Dilmun", years: "Vor rund 4000 Jahren", story: "Hier machten Händler auf dem Weg zwischen Mesopotamien und dem Industal halt." },
  },
  {
    id: "numidia", region: "north-africa", today: ["DZA"], ask: "capital", spot: { at: [6.61, 36.37], en: "Cirta", de: "Cirta" },
    en: { name: "Numidia", years: "202 to 25 BC", story: "My capital, Cirta, is called Constantine today." },
    de: { name: "Numidien", years: "202 bis 25 v. Chr.", story: "Meine Hauptstadt Cirta heißt heute Constantine." },
  },
  {
    id: "garamantes", region: "north-africa", today: ["LBY"], ask: "capital", spot: { at: [13.06, 26.54], en: "Garama", de: "Garama" },
    en: { name: "Kingdom of the Garamantes", as: "the Kingdom of the Garamantes", years: "Around 2,000 years ago", story: "In the middle of the Sahara I drew water through long tunnels under the ground." },
    de: { name: "Reich der Garamanten", as: "das Reich der Garamanten", years: "Vor rund 2000 Jahren", story: "Mitten in der Sahara holte ich Wasser durch lange unterirdische Stollen." },
  },
  {
    id: "majapahit", region: "south-east-asia", today: ["IDN"], ask: "capital", spot: { at: [112.38, -7.56], en: "Trowulan", de: "Trowulan" },
    en: { name: "Majapahit", years: "1293 to 1527", story: "Indonesia’s motto, “unity in diversity”, comes from a poem of my time." },
    de: { name: "Majapahit", years: "1293 bis 1527", story: "Indonesiens Motto „Einheit in Vielfalt“ stammt aus einem Gedicht aus meiner Zeit." },
  },
  {
    id: "bagan", region: "indochina", today: ["MMR"], ask: "capital", spot: { at: [94.86, 21.17], en: "Bagan", de: "Bagan" },
    en: { name: "Kingdom of Bagan", as: "the Kingdom of Bagan", years: "11th to 13th century", story: "Thousands of temples and pagodas are still standing in my capital." },
    de: { name: "Königreich Bagan", as: "das Königreich Bagan", years: "11. bis 13. Jahrhundert", story: "In meiner Hauptstadt stehen noch heute Tausende Tempel und Pagoden." },
  },
  {
    id: "colchis", region: "caucasus", today: ["GEO"], ask: "place",
    en: { name: "Colchis", years: "In ancient times", story: "The Argonauts sailed here to fetch the Golden Fleece. In my mountains sheepskins were used to catch gold dust." },
    de: { name: "Kolchis", years: "In der Antike", story: "Hierher segelten die Argonauten, um das Goldene Vlies zu holen. In den Bergen fing man Goldstaub mit Schaffellen." },
  },
  {
    id: "bukhara", region: "central-asia", today: ["UZB"], ask: "capital", spot: { at: [64.42, 39.77], en: "Bukhara", de: "Buchara" },
    en: { name: "Emirate of Bukhara", as: "the Emirate of Bukhara", years: "1785 to 1920", story: "I lay on the Silk Road. The old town of Bukhara is a World Heritage Site." },
    de: { name: "Emirat Buchara", as: "das Emirat Buchara", years: "1785 bis 1920", story: "Ich lag an der Seidenstraße. Die Altstadt von Buchara ist Weltkulturerbe." },
  },
  {
    id: "transcaucasia", region: "caucasus", today: ["GEO", "ARM", "AZE"], ask: "name",
    en: { name: "Transcaucasian Federation", as: "the Transcaucasian Federation", years: "April to May 1918", story: "After only five weeks I became three countries." },
    de: { name: "Transkaukasische Föderation", as: "die Transkaukasische Föderation", years: "April bis Mai 1918", story: "Nach nur fünf Wochen wurden aus mir drei Länder." },
  },
  {
    id: "cisplatina", region: "la-plata", today: ["URY"], ask: "name",
    en: { name: "Cisplatina", years: "Until 1828", story: "I was the southernmost province of Brazil. In 1828 I became independent as Uruguay." },
    de: { name: "Cisplatina", years: "Bis 1828", story: "Ich war die südlichste Provinz Brasiliens. 1828 wurde ich als Uruguay unabhängig." },
  },
  {
    id: "rio-de-la-plata", region: "la-plata", today: ["ARG"], ask: "capital", we: true, spot: { at: [-58.4, -34.61], en: "Buenos Aires", de: "Buenos Aires" },
    en: { name: "United Provinces of the Río de la Plata", as: "the United Provinces of the Río de la Plata", years: "1810 to 1831", story: "“Plata” means silver. There is silver in the name Argentina too: “argentum” in Latin." },
    de: { name: "Vereinigte Provinzen des Río de la Plata", as: "die Vereinigten Provinzen des Río de la Plata", years: "1810 bis 1831", story: "„Plata“ heißt Silber. Auch im Namen Argentinien steckt Silber, auf Latein „argentum“." },
  },
  {
    id: "new-granada", region: "andes", today: ["COL", "PAN"], ask: "name",
    en: { name: "Republic of New Granada", as: "the Republic of New Granada", years: "1831 to 1858", story: "The two stayed together for a long time: Panama did not leave Colombia until 1903." },
    de: { name: "Republik Neugranada", as: "die Republik Neugranada", years: "1831 bis 1858", story: "Die beiden blieben noch lange zusammen: Erst 1903 trennte sich Panama von Kolumbien." },
  },
  {
    id: "songhai", region: "west-africa", today: ["MLI"], ask: "capital", spot: { at: [-0.04, 16.27], en: "Gao", de: "Gao" },
    en: { name: "Songhai Empire", as: "the Songhai Empire", years: "1464 to 1591", story: "The Tomb of Askia, built of mud, still stands in my capital, Gao." },
    de: { name: "Songhaireich", as: "das Songhaireich", years: "1464 bis 1591", story: "In meiner Hauptstadt Gao steht noch das Grabmal des Askia, gebaut aus Lehm." },
  },
  {
    id: "kilwa", region: "east-africa", today: ["TZA"], ask: "place", spot: { at: [39.5, -8.96], en: "Kilwa", de: "Kilwa" },
    en: { name: "Sultanate of Kilwa", as: "the Sultanate of Kilwa", years: "10th to 16th century", ask: "Where was my island?", story: "My merchants traded with Arabia, India and China." },
    de: { name: "Sultanat Kilwa", as: "das Sultanat Kilwa", years: "10. bis 16. Jahrhundert", ask: "Wo lag meine Insel?", story: "Meine Kaufleute handelten mit Arabien, Indien und China." },
  },
  {
    id: "upper-peru", region: "la-plata", today: ["BOL"], ask: "name",
    en: { name: "Upper Peru", years: "Until 1825", story: "Since 1825 I have been Bolivia, named after Simón Bolívar." },
    de: { name: "Oberperu", years: "Bis 1825", story: "Seit 1825 heiße ich Bolivien, nach Simón Bolívar." },
  },
  {
    id: "champa", region: "indochina", today: ["VNM"], ask: "place", spot: { at: [108.12, 15.77], en: "My Son", de: "My Son" },
    en: { name: "Champa", years: "Around 1,000 years ago", ask: "Where were my temples of My Son?", story: "My temples of red brick are a World Heritage Site today." },
    de: { name: "Champa", years: "Vor rund 1000 Jahren", ask: "Wo standen meine Tempel von My Son?", story: "Meine Tempel aus rotem Ziegelstein sind heute Weltkulturerbe." },
  },
  {
    id: "gandhara", region: "south-asia", today: ["PAK"], ask: "place", spot: { at: [72.83, 33.75], en: "Taxila", de: "Taxila" },
    en: { name: "Gandhara", years: "Around 2,000 years ago", ask: "Where was my city Taxila?", story: "Greek and Buddhist art met here." },
    de: { name: "Gandhara", years: "Vor rund 2000 Jahren", ask: "Wo lag meine Stadt Taxila?", story: "Hier trafen sich griechische und buddhistische Kunst." },
  },
  {
    id: "bactria", region: "central-asia", today: ["AFG"], ask: "capital", spot: { at: [66.9, 36.76], en: "Balkh", de: "Balch" },
    en: { name: "Bactria", years: "In ancient times", story: "The camel with two humps is named after me: the Bactrian camel." },
    de: { name: "Baktrien", years: "In der Antike", story: "Das Kamel mit zwei Höckern heißt nach mir auch Baktrisches Kamel." },
  },
  {
    id: "ionian-islands", region: "aegean", today: ["GRC"], ask: "place", we: true, spot: { at: [19.9, 39.6], en: "Corfu", de: "Korfu" },
    en: { name: "United States of the Ionian Islands", as: "the United States of the Ionian Islands", years: "1815 to 1864", story: "We were under British protection. In 1864 we joined Greece." },
    de: { name: "Vereinigte Staaten der Ionischen Inseln", as: "die Vereinigten Staaten der Ionischen Inseln", years: "1815 bis 1864", story: "Wir standen unter britischem Schutz. 1864 kamen wir zu Griechenland." },
  },
  {
    id: "pleasant-island", region: "pacific", today: ["NRU"], ask: "name", sheet: true,
    en: { name: "Pleasant Island", years: "Until 1888", story: "A British captain called me that in 1798 because I looked so attractive." },
    de: { name: "Pleasant Island", years: "Bis 1888", story: "1798 nannte mich ein britischer Kapitän so, weil ich so schön aussah." },
  },
  {
    id: "neutral-moresnet", region: "central-europe", today: ["BEL"], ask: "place", spot: { at: [6.01, 50.71], en: "Kelmis", de: "Kelmis" },
    en: { name: "Neutral Moresnet", years: "1816 to 1920", story: "In 1908 people wanted to make me the first Esperanto state: Amikejo, place of friendship." },
    de: { name: "Neutral-Moresnet", years: "1816 bis 1920", story: "1908 wollte man mich zum ersten Esperanto-Staat machen: Amikejo, Ort der Freundschaft." },
  },
  {
    id: "cospaia", region: "italy", today: ["ITA"], ask: "place", spot: { at: [12.18, 43.55], en: "Cospaia", de: "Cospaia" },
    en: { name: "Republic of Cospaia", as: "the Republic of Cospaia", years: "1440 to 1826", story: "A border treaty had simply forgotten my village, so it was free for almost 400 years." },
    de: { name: "Republik Cospaia", as: "die Republik Cospaia", years: "1440 bis 1826", story: "Ein Grenzvertrag hatte mein Dorf einfach vergessen. So war es fast 400 Jahre lang frei." },
  },
  {
    id: "bottleneck", region: "central-europe", today: ["DEU"], ask: "place", spot: { at: [7.8, 50.05], en: "Lorch", de: "Lorch" },
    en: { name: "Free State of Bottleneck", as: "the Free State of Bottleneck", years: "1919 to 1923", story: "Two occupation zones were drawn with a compass. I was left between them, as narrow as the neck of a bottle." },
    de: { name: "Freistaat Flaschenhals", as: "der Freistaat Flaschenhals", years: "1919 bis 1923", story: "Zwei Besatzungszonen wurden mit dem Zirkel gezogen. Dazwischen blieb ich übrig, schmal wie ein Flaschenhals." },
  },
  {
    id: "new-netherland", region: "north-america", today: ["USA"], ask: "place", spot: { at: [-74.01, 40.71], en: "New Amsterdam", de: "Neu-Amsterdam" },
    en: { name: "New Netherland", years: "In the 17th century", story: "My town New Amsterdam became New York." },
    de: { name: "Neuniederland", years: "Im 17. Jahrhundert", story: "Aus meiner Stadt Neu-Amsterdam wurde New York." },
  },
  {
    id: "aksum", region: "east-africa", today: ["ETH"], ask: "capital", spot: { at: [38.72, 14.13], en: "Aksum", de: "Aksum" },
    en: { name: "Kingdom of Aksum", as: "the Kingdom of Aksum", years: "Until the 10th century", story: "Giant pillars, each cut from a single stone, still stand in my capital." },
    de: { name: "Reich von Aksum", as: "das Reich von Aksum", years: "Bis ins 10. Jahrhundert", story: "In meiner Hauptstadt stehen noch riesige Säulen, jede aus einem einzigen Stein." },
  },
  {
    id: "french-west-africa", region: "west-africa", ask: "name", boss: true,
    today: ["MRT", "SEN", "MLI", "GIN", "CIV", "BFA", "BEN", "NER"],
    en: { name: "French West Africa", years: "1895 to 1958", story: "In the end I was made up of eight territories. Guinea became independent in 1958, the other seven in 1960." },
    de: { name: "Französisch-Westafrika", years: "1895 bis 1958", story: "Zuletzt gehörten acht Gebiete zu mir. Guinea wurde 1958 unabhängig, die anderen sieben 1960." },
  },
  {
    id: "french-equatorial-africa", region: "equatorial-africa", today: ["TCD", "CAF", "COG", "GAB"], ask: "name", boss: true,
    en: { name: "French Equatorial Africa", years: "1910 to 1958", story: "In August 1960 all four countries became independent within a week, one every two days." },
    de: { name: "Französisch-Äquatorialafrika", years: "1910 bis 1958", story: "Im August 1960 wurden alle vier Länder in einer Woche unabhängig, alle zwei Tage eines." },
  },
  {
    id: "soviet-union", region: "soviet", ask: "name", boss: true,
    today: ["RUS", "EST", "LVA", "LTU", "BLR", "UKR", "MDA", "GEO", "ARM", "AZE", "KAZ", "UZB", "TKM", "KGZ", "TJK"],
    en: { name: "Soviet Union", as: "the Soviet Union", years: "1922 to 1991", story: "I was the largest country in the world. Today 15 countries lie there." },
    de: { name: "Sowjetunion", as: "die Sowjetunion", years: "1922 bis 1991", story: "Ich war das größte Land der Welt. Heute liegen dort 15 Länder." },
  },
];

import type { GhostEntry } from "./ghosts";

export const EASY_GHOSTS: readonly GhostEntry[] = [
  {
    id: "siam", region: "indochina", today: ["THA"], ask: "name",
    en: { name: "Siam", years: "Until 1939", story: "In 1939 I was renamed Thailand. The Siamese cat is still named after me." },
    de: { name: "Siam", years: "Bis 1939", story: "1939 bekam ich den Namen Thailand. Die Siamkatze heißt bis heute nach mir." },
  },
  {
    id: "persia", region: "middle-east", today: ["IRN"], ask: "name",
    en: { name: "Persia", years: "Until 1935", story: "At home I had long been called Iran. In 1935 the Shah asked the rest of the world to do the same." },
    de: { name: "Persien", years: "Bis 1935", story: "Zu Hause hieß ich längst Iran. 1935 bat der Schah auch den Rest der Welt, mich so zu nennen." },
  },
  {
    id: "ceylon", region: "south-asia", today: ["LKA"], ask: "name",
    en: { name: "Ceylon", years: "Until 1972", story: "In 1972 I became Sri Lanka. My old name is still on many packets of tea." },
    de: { name: "Ceylon", years: "Bis 1972", story: "1972 wurde ich Sri Lanka. Auf vielen Teepackungen steht noch mein alter Name." },
  },
  {
    id: "burma", region: "indochina", today: ["MMR"], ask: "name",
    en: { name: "Burma", years: "Until 1989", story: "In 1989 the government changed my name to Myanmar. Both names come from the same word." },
    de: { name: "Birma", years: "Bis 1989", story: "1989 änderte die Regierung meinen Namen in Myanmar. Beide Namen gehen auf dasselbe Wort zurück." },
  },
  {
    id: "zaire", region: "central-africa", today: ["COD"], ask: "name",
    en: { name: "Zaire", years: "1971 to 1997", story: "In 1997 I became the Democratic Republic of the Congo. Zaire was also a name for the great river." },
    de: { name: "Zaire", years: "1971 bis 1997", story: "1997 wurde ich die Demokratische Republik Kongo. Zaire war auch ein Name für den großen Fluss." },
  },
  {
    id: "swaziland", region: "southern-africa", today: ["SWZ"], ask: "name",
    en: { name: "Swaziland", years: "Until 2018", story: "Fifty years after independence the King renamed me Eswatini, which means land of the Swazis." },
    de: { name: "Swasiland", years: "Bis 2018", story: "Fünfzig Jahre nach der Unabhängigkeit nannte mich der König Eswatini. Das heißt: Land der Swasi." },
  },
  {
    id: "abyssinia", region: "east-africa", today: ["ETH"], ask: "name",
    en: { name: "Abyssinia", years: "Into the 20th century", story: "That was mostly what foreigners called me. I have called myself Ethiopia for a very long time." },
    de: { name: "Abessinien", years: "Bis ins 20. Jahrhundert", story: "So nannte mich vor allem das Ausland. Ich selbst sage schon sehr lange Äthiopien." },
  },
  {
    id: "gold-coast", region: "west-africa", today: ["GHA"], ask: "name",
    en: { name: "Gold Coast", as: "the Gold Coast", years: "Until 1957", story: "In 1957 I became independent and chose the name Ghana, after an old empire further north-west." },
    de: { name: "Goldküste", as: "die Goldküste", years: "Bis 1957", story: "1957 wurde ich unabhängig und nannte mich Ghana, nach einem alten Reich weiter im Nordwesten." },
  },
  {
    id: "upper-volta", region: "west-africa", today: ["BFA"], ask: "name",
    en: { name: "Upper Volta", years: "1958 to 1984", story: "Since 1984 my name has been Burkina Faso. It means something like land of upright people." },
    de: { name: "Obervolta", years: "1958 bis 1984", story: "Seit 1984 heiße ich Burkina Faso. Das bedeutet etwa: Land der aufrechten Menschen." },
  },
  {
    id: "carthage", region: "north-africa", today: ["TUN"], ask: "capital", spot: { at: [10.32, 36.85], en: "Carthage", de: "Karthago" },
    en: { name: "Carthage", years: "About 814 to 146 BC", ask: "Where was my city?", story: "My ruins lie on the edge of Tunis. Hannibal, who crossed the Alps with elephants, came from here." },
    de: { name: "Karthago", years: "Um 814 bis 146 v. Chr.", ask: "Wo lag meine Stadt?", story: "Meine Ruinen liegen am Rand von Tunis. Hannibal, der mit Elefanten über die Alpen zog, kam von hier." },
  },
  {
    id: "babylonia", region: "middle-east", today: ["IRQ"], ask: "capital", spot: { at: [44.42, 32.54], en: "Babylon", de: "Babylon" },
    en: { name: "Babylonia", years: "About 1894 to 539 BC", story: "The ruins of my capital, Babylon, lie about 85 kilometres south of Baghdad." },
    de: { name: "Babylonien", years: "Um 1894 bis 539 v. Chr.", story: "Die Ruinen meiner Hauptstadt Babylon liegen rund 85 Kilometer südlich von Bagdad." },
  },
  {
    id: "aztecs", region: "mexico", today: ["MEX"], ask: "capital", spot: { at: [-99.13, 19.43], en: "Tenochtitlan", de: "Tenochtitlan" },
    en: { name: "Aztec Empire", as: "the Aztec Empire", years: "1428 to 1521", story: "My capital, Tenochtitlan, stood on an island in a lake. Today Mexico City is there." },
    de: { name: "Aztekenreich", as: "das Aztekenreich", years: "1428 bis 1521", story: "Meine Hauptstadt Tenochtitlan lag auf einer Insel in einem See. Heute steht dort Mexiko-Stadt." },
  },
  {
    id: "inca", region: "andes", today: ["PER"], ask: "capital", spot: { at: [-71.98, -13.52], en: "Cusco", de: "Cusco" },
    en: { name: "Inca Empire", as: "the Inca Empire", years: "1438 to 1533", story: "My capital was Cusco, high in the Andes. My people built Machu Picchu as well." },
    de: { name: "Inkareich", as: "das Inkareich", years: "1438 bis 1533", story: "Meine Hauptstadt war Cusco, hoch in den Anden. Auch Machu Picchu haben meine Leute gebaut." },
  },
  {
    id: "muscat-and-oman", region: "arabia", today: ["OMN"], ask: "name",
    en: { name: "Muscat and Oman", years: "Until 1970", story: "Since 1970 I have simply been Oman. Muscat is still my capital." },
    de: { name: "Maskat und Oman", years: "Bis 1970", story: "Seit 1970 heiße ich einfach Oman. Maskat ist meine Hauptstadt geblieben." },
  },
  {
    id: "irish-free-state", region: "west-europe", today: ["IRL"], ask: "name",
    en: { name: "Irish Free State", as: "the Irish Free State", years: "1922 to 1937", story: "In 1937 I was given a new constitution and a new name: Éire, or Ireland in English." },
    de: { name: "Irischer Freistaat", as: "der Irische Freistaat", years: "1922 bis 1937", story: "1937 bekam ich eine neue Verfassung und einen neuen Namen: Éire, auf Deutsch Irland." },
  },
  {
    id: "phoenicia", region: "levant", today: ["LBN"], ask: "place",
    en: { name: "Phoenicia", years: "Around 3,000 years ago", ask: "Where were Tyre, Sidon and Byblos?", story: "My alphabet later gave rise to the Greek, the Latin and the Arabic ones." },
    de: { name: "Phönizien", years: "Vor rund 3000 Jahren", ask: "Wo lagen Tyros, Sidon und Byblos?", story: "Aus meinem Alphabet gingen später das griechische, das lateinische und das arabische hervor." },
  },
  {
    id: "new-holland", region: "oceania", today: ["AUS"], ask: "name",
    en: { name: "New Holland", years: "Into the 19th century", story: "Dutch sailors gave me that name. In the end Australia caught on instead." },
    de: { name: "Neuholland", years: "Bis ins 19. Jahrhundert", story: "So nannten mich niederländische Seefahrer. Am Ende setzte sich der Name Australien durch." },
  },
  {
    id: "gaul", region: "west-europe", today: ["FRA"], ask: "place", spot: { at: [2.35, 48.86], en: "Lutetia", de: "Lutetia" },
    en: { name: "Gaul", years: "Until 50 BC", ask: "Where was my town Lutetia?", story: "It took Julius Caesar about eight years to conquer me. Lutetia later became Paris." },
    de: { name: "Gallien", years: "Bis 50 v. Chr.", ask: "Wo lag meine Stadt Lutetia?", story: "Julius Caesar brauchte rund acht Jahre, um mich zu erobern. Aus Lutetia wurde später Paris." },
  },
  {
    id: "sparta", region: "aegean", today: ["GRC"], ask: "place", spot: { at: [22.43, 37.08], en: "Sparta", de: "Sparta" },
    en: { name: "Sparta", years: "Around 2,500 years ago", story: "My warriors were famous. Today Sparta is a small town in the south of the Peloponnese." },
    de: { name: "Sparta", years: "Vor rund 2500 Jahren", story: "Meine Krieger waren berühmt. Heute ist Sparta eine kleine Stadt im Süden der Peloponnes." },
  },
  {
    id: "two-germanys", region: "central-europe", today: ["DEU"], ask: "name", parts: ["frg", "gdr"], we: true,
    en: { name: "East and West Germany", years: "1949 to 1990", story: "On 3 October 1990 we became one country again. The day has been a public holiday ever since." },
    de: { name: "DDR und Bundesrepublik", as: "die DDR und die Bundesrepublik", years: "1949 bis 1990", story: "Am 3. Oktober 1990 wurden wir wieder ein Land. Seitdem ist dieser Tag ein Feiertag." },
  },
  {
    id: "tanganyika-and-zanzibar", region: "east-africa", today: ["TZA"], ask: "name", parts: ["tanganyika", "zanzibar"], we: true,
    en: { name: "Tanganyika and Zanzibar", years: "Until 1964", story: "We joined together in 1964. Both of us are still inside the name Tanzania." },
    de: { name: "Tanganjika und Sansibar", years: "Bis 1964", story: "1964 schlossen wir uns zusammen. Im Namen Tansania stecken wir beide noch drin." },
  },
  {
    id: "czechoslovakia", region: "central-europe", today: ["CZE", "SVK"], ask: "name",
    en: { name: "Czechoslovakia", years: "1918 to 1992", story: "I split into two countries, quite peacefully. People called it the “velvet divorce”." },
    de: { name: "Tschechoslowakei", as: "die Tschechoslowakei", years: "1918 bis 1992", story: "Ganz friedlich wurden aus mir zwei Länder. Man nannte es die „samtene Scheidung“." },
  },
  {
    id: "united-arab-republic", region: "east-mediterranean", today: ["EGY", "SYR"], ask: "name",
    en: { name: "United Arab Republic", as: "the United Arab Republic", years: "1958 to 1961", story: "The two went separate ways again in 1961. Egypt kept my name until 1971." },
    de: { name: "Vereinigte Arabische Republik", as: "die Vereinigte Arabische Republik", years: "1958 bis 1961", story: "1961 gingen beide wieder eigene Wege. Ägypten behielt meinen Namen noch bis 1971." },
  },
  {
    id: "sweden-norway", region: "nordic", today: ["SWE", "NOR"], ask: "name",
    en: { name: "Sweden-Norway", years: "1814 to 1905", story: "Two countries shared one king. In 1905 they parted without a war." },
    de: { name: "Schweden-Norwegen", years: "1814 bis 1905", story: "Zwei Länder teilten sich einen König. 1905 trennten sie sich ohne Krieg." },
  },
  {
    id: "old-sudan", region: "upper-nile", today: ["SDN", "SSD"], ask: "name",
    en: { name: "Sudan until 2011", as: "the old Sudan", years: "Until 2011", story: "I was the largest country in Africa. On 9 July 2011 South Sudan became independent." },
    de: { name: "Sudan bis 2011", as: "der alte Sudan", years: "Bis 2011", story: "Ich war das größte Land Afrikas. Am 9. Juli 2011 wurde der Südsudan unabhängig." },
  },
  {
    id: "korea", region: "korea", today: ["PRK", "KOR"], ask: "name",
    en: { name: "Korea", years: "Until 1948", story: "I was divided in 1945, and in 1948 I became two countries. My name comes from the old kingdom of Goryeo." },
    de: { name: "Korea", years: "Bis 1948", story: "1945 wurde ich geteilt, 1948 wurden aus mir zwei Länder. Mein Name kommt vom alten Königreich Goryeo." },
  },
  {
    id: "serbia-and-montenegro", region: "balkans", today: ["SRB", "MNE"], also: ["XKX"], ask: "name",
    en: { name: "Serbia and Montenegro", years: "2003 to 2006", story: "My football team still played at the 2006 World Cup, although I no longer existed by then." },
    de: { name: "Serbien und Montenegro", years: "2003 bis 2006", story: "Bei der WM 2006 spielte meine Fußballmannschaft noch, obwohl es mich da schon nicht mehr gab." },
  },
  {
    id: "gran-colombia", region: "andes", today: ["COL", "VEN", "ECU", "PAN"], ask: "name", boss: true,
    en: { name: "Gran Colombia", years: "1819 to 1831", story: "Simón Bolívar was my first president. After little more than ten years I broke apart." },
    de: { name: "Großkolumbien", years: "1819 bis 1831", story: "Simón Bolívar war mein erster Präsident. Nach gut zehn Jahren brach ich auseinander." },
  },
  {
    id: "yugoslavia", region: "balkans", today: ["SVN", "HRV", "BIH", "SRB", "MNE", "MKD"], also: ["XKX"], ask: "name", boss: true,
    en: { name: "Yugoslavia", years: "1918 to 1992", story: "My name means land of the South Slavs. From 1991 on I broke apart." },
    de: { name: "Jugoslawien", years: "1918 bis 1992", story: "Mein Name bedeutet: Land der Südslawen. Ab 1991 brach ich auseinander." },
  },
  {
    id: "central-american-federation", region: "central-america", today: ["GTM", "SLV", "HND", "NIC", "CRI"], ask: "name", boss: true,
    en: { name: "Central American Federation", as: "the Central American Federation", years: "1823 to 1841", story: "My flag was blue and white. All five countries still have both colours in theirs." },
    de: { name: "Zentralamerikanische Föderation", as: "die Zentralamerikanische Föderation", years: "1823 bis 1841", story: "Meine Flagge war blau und weiß. Beide Farben stehen noch heute in allen fünf Flaggen." },
  },
  {
    id: "kalmar-union", region: "nordic", today: ["DNK", "NOR", "SWE", "FIN", "ISL"], ask: "name", boss: true,
    en: { name: "Kalmar Union", as: "the Kalmar Union", years: "1397 to 1523", story: "Queen Margaret I brought three kingdoms under one crown. Finland and Iceland came with them." },
    de: { name: "Kalmarer Union", as: "die Kalmarer Union", years: "1397 bis 1523", story: "Königin Margarethe I. brachte drei Reiche unter eine Krone. Finnland und Island kamen mit." },
  },
];

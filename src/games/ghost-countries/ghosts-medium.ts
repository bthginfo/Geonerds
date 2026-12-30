import type { GhostEntry } from "./ghosts";

export const MEDIUM_GHOSTS: readonly GhostEntry[] = [
  {
    id: "dahomey", region: "west-africa", today: ["BEN"], ask: "name",
    en: { name: "Dahomey", years: "Until 1975", story: "In 1975 I was renamed Benin, after the bay off my coast." },
    de: { name: "Dahomey", years: "Bis 1975", story: "1975 wurde ich in Benin umbenannt, nach der Bucht vor meiner Küste." },
  },
  {
    id: "bechuanaland", region: "southern-africa", today: ["BWA"], ask: "name",
    en: { name: "Bechuanaland", years: "1885 to 1966", story: "I became independent in 1966. Botswana, my name since then, comes from the Tswana people." },
    de: { name: "Betschuanaland", years: "1885 bis 1966", story: "1966 wurde ich unabhängig. Seitdem heiße ich Botswana, nach dem Volk der Tswana." },
  },
  {
    id: "basutoland", region: "southern-africa", today: ["LSO"], ask: "name",
    en: { name: "Basutoland", years: "Until 1966", story: "South Africa surrounds me on all sides. Since independence in 1966 I have been Lesotho." },
    de: { name: "Basutoland", years: "Bis 1966", story: "Südafrika umgibt mich auf allen Seiten. Seit der Unabhängigkeit 1966 heiße ich Lesotho." },
  },
  {
    id: "nyasaland", region: "southern-africa", today: ["MWI"], ask: "name",
    en: { name: "Nyasaland", years: "1907 to 1964", story: "“Nyasa” means lake: the great Lake Malawi lies on my eastern side. I have been Malawi since 1964." },
    de: { name: "Njassaland", years: "1907 bis 1964", story: "„Nyasa“ heißt See: Der große Malawisee liegt an meiner Ostseite. Seit 1964 bin ich Malawi." },
  },
  {
    id: "northern-rhodesia", region: "southern-africa", today: ["ZMB"], ask: "name",
    en: { name: "Northern Rhodesia", years: "1911 to 1964", story: "My Olympic team came to Tokyo in 1964 as Northern Rhodesia. On the day of the closing ceremony it was Zambia." },
    de: { name: "Nordrhodesien", years: "1911 bis 1964", story: "Mein Olympiateam kam 1964 als Nordrhodesien nach Tokio. Am Tag der Schlussfeier hieß es Sambia." },
  },
  {
    id: "british-honduras", region: "central-america", today: ["BLZ"], ask: "name",
    en: { name: "British Honduras", years: "Until 1973", story: "I was given the name Belize in 1973 and became independent in 1981. English is my official language." },
    de: { name: "Britisch-Honduras", years: "Bis 1973", story: "1973 bekam ich den Namen Belize, 1981 wurde ich unabhängig. Meine Amtssprache ist Englisch." },
  },
  {
    id: "british-guiana", region: "andes", today: ["GUY"], ask: "name",
    en: { name: "British Guiana", years: "Until 1966", story: "Since independence in 1966 I have spelt my name Guyana. It probably means land of many waters." },
    de: { name: "Britisch-Guayana", years: "Bis 1966", story: "Seit der Unabhängigkeit 1966 schreibe ich mich Guyana. Das heißt wohl: Land der vielen Wasser." },
  },
  {
    id: "dutch-guiana", region: "andes", today: ["SUR"], ask: "name",
    en: { name: "Dutch Guiana", years: "Until 1975", story: "In 1667 the Dutch kept me and left New York to England. I have been independent since 1975." },
    de: { name: "Niederländisch-Guayana", years: "Bis 1975", story: "1667 behielten die Niederlande mich und überließen England New York. Seit 1975 bin ich unabhängig." },
  },
  {
    id: "portuguese-guinea", region: "senegal", today: ["GNB"], ask: "name",
    en: { name: "Portuguese Guinea", years: "Until 1974", story: "So that nobody mixes me up with Guinea, I added the name of my capital: Bissau." },
    de: { name: "Portugiesisch-Guinea", years: "Bis 1974", story: "Damit mich niemand mit Guinea verwechselt, hängte ich den Namen meiner Hauptstadt an: Bissau." },
  },
  {
    id: "spanish-guinea", region: "central-africa", today: ["GNQ"], ask: "name",
    en: { name: "Spanish Guinea", years: "Until 1968", story: "Since independence in 1968 I have been Equatorial Guinea. Spanish is still an official language." },
    de: { name: "Spanisch-Guinea", years: "Bis 1968", story: "Seit der Unabhängigkeit 1968 heiße ich Äquatorialguinea. Spanisch ist bis heute Amtssprache." },
  },
  {
    id: "trucial-states", region: "arabia", today: ["ARE"], ask: "name", we: true,
    en: { name: "Trucial States", as: "the Trucial States", years: "Until 1971", story: "Our name came from truces with Britain. In 1971 we became the United Arab Emirates." },
    de: { name: "Vertragsstaaten am Golf", as: "die Vertragsstaaten am Golf", years: "Bis 1971", story: "So hießen wir wegen unserer Verträge mit Großbritannien. 1971 wurden wir die Vereinigten Arabischen Emirate." },
  },
  {
    id: "hejaz-and-nejd", region: "arabia", today: ["SAU"], ask: "name", we: true,
    en: { name: "Hejaz and Nejd", years: "Until 1932", story: "In 1932 we became the Kingdom of Saudi Arabia. Mecca and Medina lie in the Hejaz." },
    de: { name: "Hedschas und Nadschd", years: "Bis 1932", story: "1932 wurden wir das Königreich Saudi-Arabien. Im Hedschas liegen Mekka und Medina." },
  },
  {
    id: "new-hebrides", region: "pacific", today: ["VUT"], ask: "name", we: true, sheet: true,
    en: { name: "New Hebrides", as: "the New Hebrides", years: "1906 to 1980", story: "Britain and France governed us together. Since 1980 we have been Vanuatu." },
    de: { name: "Neue Hebriden", as: "die Neuen Hebriden", years: "1906 bis 1980", story: "Großbritannien und Frankreich regierten uns gemeinsam. Seit 1980 sind wir Vanuatu." },
  },
  {
    id: "friendly-islands", region: "pacific", today: ["TON"], ask: "name", we: true, sheet: true,
    en: { name: "Friendly Islands", as: "the Friendly Islands", years: "In the 18th century", story: "Captain Cook called us that in 1773 because he was given a friendly welcome." },
    de: { name: "Freundschaftsinseln", as: "die Freundschaftsinseln", years: "Im 18. Jahrhundert", story: "James Cook nannte uns 1773 so, weil er freundlich empfangen wurde." },
  },
  {
    id: "malaya", region: "south-east-asia", today: ["MYS"], ask: "name", parts: ["malaya"],
    en: { name: "Malaya", years: "1948 to 1963", story: "In 1963 I joined Sabah, Sarawak and Singapore to form Malaysia. Singapore left in 1965." },
    de: { name: "Malaya", years: "1948 bis 1963", story: "1963 wurde ich mit Sabah, Sarawak und Singapur zu Malaysia. Singapur ist seit 1965 eigenständig." },
  },
  {
    id: "dutch-east-indies", region: "south-east-asia", today: ["IDN"], ask: "name",
    en: { name: "Dutch East Indies", as: "the Dutch East Indies", years: "1800 to 1949", story: "I declared my independence in 1945. The Netherlands recognised it in 1949." },
    de: { name: "Niederländisch-Indien", years: "1800 bis 1949", story: "1945 rief ich meine Unabhängigkeit aus. 1949 erkannten die Niederlande sie an." },
  },
  {
    id: "wallachia", region: "balkans", today: ["ROU"], ask: "place",
    en: { name: "Wallachia", years: "Until 1859", story: "My prince Vlad III gave Count Dracula his name. Since 1859 I have been part of what is now Romania." },
    de: { name: "Walachei", as: "die Walachei", years: "Bis 1859", story: "Mein Fürst Vlad III. gab Graf Dracula den Namen. Seit 1859 gehöre ich zum heutigen Rumänien." },
  },
  {
    id: "nabataea", region: "levant", today: ["JOR"], ask: "capital", spot: { at: [35.44, 30.33], en: "Petra", de: "Petra" },
    en: { name: "Nabataean Kingdom", as: "the Nabataean Kingdom", years: "Until AD 106", story: "My capital was Petra, carved out of rose-red rock." },
    de: { name: "Nabatäerreich", as: "das Nabatäerreich", years: "Bis 106 n. Chr.", story: "Meine Hauptstadt war Petra, aus rosarotem Fels gehauen." },
  },
  {
    id: "saint-domingue", region: "caribbean", today: ["HTI"], ask: "name",
    en: { name: "Saint-Domingue", years: "1697 to 1804", story: "In 1804 I became independent as Haiti, a Taíno name that means land of high mountains." },
    de: { name: "Saint-Domingue", years: "1697 bis 1804", story: "1804 wurde ich als Haiti unabhängig. Der Name der Taíno bedeutet: Land der hohen Berge." },
  },
  {
    id: "newfoundland", region: "north-atlantic", today: ["CAN"], ask: "place", parts: ["newfoundland"],
    en: { name: "Newfoundland", years: "1907 to 1949", story: "In 1948 a narrow majority voted for Canada. I have been one of its provinces since 1949." },
    de: { name: "Neufundland", years: "1907 bis 1949", story: "1948 stimmte eine knappe Mehrheit für Kanada. Seit 1949 bin ich dort eine Provinz." },
  },
  {
    id: "khmer-empire", region: "indochina", today: ["KHM"], ask: "capital", spot: { at: [103.87, 13.42], en: "Angkor", de: "Angkor" },
    en: { name: "Khmer Empire", as: "the Khmer Empire", years: "802 to 1431", story: "Angkor Wat stands in my capital, Angkor. The temple is also on the flag of Cambodia." },
    de: { name: "Khmer-Reich", as: "das Khmer-Reich", years: "802 bis 1431", story: "In meiner Hauptstadt Angkor steht Angkor Wat. Der Tempel ist auch auf der Flagge Kambodschas." },
  },
  {
    id: "helvetic-republic", region: "central-europe", today: ["CHE"], ask: "name",
    en: { name: "Helvetic Republic", as: "the Helvetic Republic", years: "1798 to 1803", story: "You still meet my name: the CH on Swiss cars stands for Confoederatio Helvetica." },
    de: { name: "Helvetische Republik", as: "die Helvetische Republik", years: "1798 bis 1803", story: "Mein Name fährt noch mit: Das CH auf Schweizer Autos steht für Confoederatio Helvetica." },
  },
  {
    id: "hittites", region: "anatolia", today: ["TUR"], ask: "capital", spot: { at: [34.62, 40.02], en: "Hattusa", de: "Hattusa" },
    en: { name: "Hittite Empire", as: "the Hittite Empire", years: "About 1650 to 1190 BC", story: "One of the oldest peace treaties in the world is mine. A copy hangs at the UN in New York." },
    de: { name: "Hethiterreich", as: "das Reich der Hethiter", years: "Um 1650 bis 1190 v. Chr.", story: "Von mir stammt einer der ältesten Friedensverträge der Welt. Eine Kopie hängt bei der UNO in New York." },
  },
  {
    id: "cathay", region: "east-asia", today: ["CHN"], ask: "name",
    en: { name: "Cathay", years: "In the Middle Ages", story: "That was Marco Polo’s name for northern China. An airline from Hong Kong still carries it." },
    de: { name: "Kathai", years: "Im Mittelalter", story: "So nannte Marco Polo den Norden Chinas. Als Cathay lebt der Name in einer Fluglinie aus Hongkong weiter." },
  },
  {
    id: "zipangu", region: "east-asia", today: ["JPN"], ask: "name",
    en: { name: "Cipangu", years: "In the Middle Ages", story: "That is what Marco Polo called me. He never came here, but raved about a palace with a golden roof." },
    de: { name: "Zipangu", years: "Im Mittelalter", story: "So hieß ich bei Marco Polo. Er war nie hier, schwärmte aber von einem Palast mit goldenem Dach." },
  },
  {
    id: "dacia", region: "balkans", today: ["ROU"], ask: "capital", spot: { at: [23.31, 45.62], en: "Sarmizegetusa", de: "Sarmizegetusa" },
    en: { name: "Dacia", years: "Until AD 106", story: "In AD 106 the Romans conquered me. The Romanian car maker Dacia is named after me." },
    de: { name: "Dakien", years: "Bis 106 n. Chr.", story: "Im Jahr 106 eroberten mich die Römer. Nach mir heißt die rumänische Automarke Dacia." },
  },
  {
    id: "granada", region: "west-europe", today: ["ESP"], ask: "capital", spot: { at: [-3.59, 37.18], en: "Granada", de: "Granada" },
    en: { name: "Emirate of Granada", as: "the Emirate of Granada", years: "1232 to 1492", story: "The Alhambra, the famous palace of the Nasrids, stands in my capital." },
    de: { name: "Emirat von Granada", as: "das Emirat von Granada", years: "1232 bis 1492", story: "In meiner Hauptstadt steht die Alhambra, der berühmte Palast der Nasriden." },
  },
  {
    id: "etruria", region: "italy", today: ["ITA"], ask: "place",
    en: { name: "Etruria", years: "Around 2,500 years ago", story: "Tuscany owes me its name: it comes from the Etruscans." },
    de: { name: "Etrurien", years: "Vor rund 2500 Jahren", story: "Die Toskana verdankt mir ihren Namen: Er kommt von den Etruskern." },
  },
  {
    id: "mali-federation", region: "west-africa", today: ["SEN", "MLI"], ask: "name",
    en: { name: "Mali Federation", as: "the Mali Federation", years: "1959 to 1960", story: "I became independent on 20 June 1960 and broke apart just two months later." },
    de: { name: "Mali-Föderation", as: "die Mali-Föderation", years: "1959 bis 1960", story: "Am 20. Juni 1960 wurde ich unabhängig. Nur zwei Monate später zerbrach ich." },
  },
  {
    id: "senegambia", region: "senegal", today: ["SEN", "GMB"], ask: "name",
    en: { name: "Senegambia", years: "1982 to 1989", story: "Two countries joined up and still stayed independent. It was over after seven years." },
    de: { name: "Senegambia", years: "1982 bis 1989", story: "Zwei Länder taten sich zusammen und blieben doch selbstständig. Nach sieben Jahren war Schluss." },
  },
  {
    id: "iberian-union", region: "west-europe", today: ["ESP", "PRT"], ask: "name",
    en: { name: "Iberian Union", as: "the Iberian Union", years: "1580 to 1640", story: "Two countries shared their king for 60 years. Portugal still celebrates the end of that, on 1 December." },
    de: { name: "Iberische Union", as: "die Iberische Union", years: "1580 bis 1640", story: "60 Jahre lang teilten sich zwei Länder ihren König. Portugal feiert das Ende bis heute, am 1. Dezember." },
  },
  {
    id: "great-britain-and-ireland", region: "british-isles", today: ["GBR", "IRL"], ask: "name",
    en: { name: "United Kingdom of Great Britain and Ireland", as: "the United Kingdom of Great Britain and Ireland", years: "1801 to 1922", story: "The red diagonal cross in the Union Jack stands for Ireland. It is still there today." },
    de: { name: "Vereinigtes Königreich Großbritannien und Irland", as: "das Vereinigte Königreich Großbritannien und Irland", years: "1801 bis 1922", story: "Das schräge rote Kreuz in der britischen Flagge steht für Irland. Es ist bis heute darin geblieben." },
  },
  {
    id: "united-netherlands", region: "central-europe", today: ["NLD", "BEL"], also: ["LUX"], ask: "name",
    en: { name: "United Kingdom of the Netherlands", as: "the United Kingdom of the Netherlands", years: "1815 to 1830", story: "Belgium broke away in 1830. The unrest began after an opera in Brussels." },
    de: { name: "Vereinigtes Königreich der Niederlande", as: "das Vereinigte Königreich der Niederlande", years: "1815 bis 1830", story: "1830 machte sich Belgien selbstständig. Die Unruhen begannen nach einer Oper in Brüssel." },
  },
];

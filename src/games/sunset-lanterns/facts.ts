import type { Locale } from "@/lib/types";

/**
 * One line about how Ramadan evenings are spent in a place, or about its clocks.
 * Each was confirmed by at least two independent sources. Keys are the English city names.
 */
export const FACTS: Record<string, Record<Locale, string>> = {
  // Pacific and Australia
  Kiritimati: {
    en: "No inhabited place reaches a new day earlier than Kiritimati. That is why this evening starts here.",
    de: "Kein bewohnter Ort erreicht einen neuen Tag früher als Kiritimati. Deshalb beginnt auch dieser Abend hier.",
  },
  Apia: {
    en: "The date line runs between Samoa and American Samoa. The calendars of the two neighbours are a whole day apart.",
    de: "Zwischen Samoa und Amerikanisch-Samoa verläuft die Datumsgrenze. Nach dem Kalender trennt die Nachbarn ein ganzer Tag.",
  },
  "Pago Pago": {
    en: "In Apia, just across the date line, the calendar is already one day ahead at this sunset.",
    de: "In Apia gleich jenseits der Datumsgrenze ist man bei diesem Sonnenuntergang schon einen Tag weiter.",
  },
  Sydney: {
    en: "In Ramadan the suburb of Lakemba turns into a night market with food from all over the world.",
    de: "Im Ramadan wird der Stadtteil Lakemba nachts zu einem großen Markt mit Essen aus aller Welt.",
  },
  // East and South-East Asia
  Beijing: {
    en: "Officially all of China keeps the same time. In the far west the sun therefore sets more than two hours later.",
    de: "Offiziell gilt in ganz China dieselbe Uhrzeit. Ganz im Westen geht die Sonne deshalb über zwei Stunden später unter.",
  },
  "Bandar Seri Begawan": {
    en: "In Brunei’s capital a cannon shot tells people that it is time for sungkai, the evening meal of Ramadan.",
    de: "In Bruneis Hauptstadt meldet ein Kanonenschuss, dass es Zeit für Sungkai ist, das Abendessen im Ramadan.",
  },
  Semarang: {
    en: "Semarang greets Ramadan with drums and cannons. Their sounds, “dug” and “der”, gave the Dugderan festival its name.",
    de: "Semarang begrüßt den Ramadan mit Trommeln und Kanonen. Ihr Klang, „dug“ und „der“, gab dem Fest Dugderan den Namen.",
  },
  Jakarta: {
    en: "Indonesian has a word of its own for passing the time until sunset in Ramadan: ngabuburit.",
    de: "Für das Warten auf den Sonnenuntergang im Ramadan gibt es in Indonesien ein eigenes Wort: Ngabuburit.",
  },
  Singapore: {
    en: "In Ramadan strings of lights shine above the evening market in the district of Geylang Serai.",
    de: "Im Ramadan leuchten im Stadtteil Geylang Serai Lichterketten über dem Abendmarkt.",
  },
  "Kuala Lumpur": {
    en: "In Ramadan the mosque in Kampung Baru gives away thousands of portions of spiced rice porridge a day: bubur lambuk.",
    de: "Die Moschee in Kampung Baru verschenkt im Ramadan täglich Tausende Portionen gewürzten Reisbrei: Bubur Lambuk.",
  },
  "Banda Aceh": {
    en: "Mosques in Aceh cook kanji rumbi for everyone in Ramadan, a rice porridge with more than a dozen spices.",
    de: "In Aceh kochen Moscheen im Ramadan für alle Kanji Rumbi, einen Reisbrei mit mehr als einem Dutzend Gewürzen.",
  },
  // South and Central Asia
  Dhaka: {
    en: "On Ramadan afternoons food stalls fill Chawkbazar, the centuries-old market in the old town.",
    de: "An Ramadannachmittagen reihen sich auf dem jahrhundertealten Markt Chawkbazar in der Altstadt die Essensstände.",
  },
  Kolkata: {
    en: "All of India keeps the same time. In Kolkata the sun therefore sets about an hour earlier than in Mumbai.",
    de: "In ganz Indien gilt dieselbe Uhrzeit. In Kalkutta geht die Sonne deshalb rund eine Stunde früher unter als in Mumbai.",
  },
  Kathmandu: {
    en: "Nepal’s clocks are 15 minutes ahead of India’s. Time zones with quarter hours are very rare.",
    de: "Nepals Uhren gehen denen in Indien 15 Minuten voraus. Zeitzonen mit Viertelstunden sind sehr selten.",
  },
  Colombo: {
    en: "Mosques in Sri Lanka cook kanji in Ramadan, a rice porridge, and share it with the neighbourhood.",
    de: "In Sri Lanka kochen Moscheen im Ramadan Kanji, einen Reisbrei, und teilen ihn mit der Nachbarschaft.",
  },
  Hyderabad: {
    en: "Ramadan here means haleem, a stew of wheat, lentils and meat that cooks for hours. Its name is protected.",
    de: "Zum Ramadan gehört hier Haleem, ein Eintopf aus Weizen, Linsen und Fleisch, der stundenlang kocht. Der Name ist geschützt.",
  },
  "New Delhi": {
    en: "Thousands wait in the courtyard of the Jama Masjid in Ramadan for the bang that announces sunset.",
    de: "Im Hof der Jama Masjid warten im Ramadan Tausende auf den Knall, der den Sonnenuntergang verkündet.",
  },
  Malé: {
    en: "Before Ramadan, families in the Maldives meet for maahefun, a feast with fish and coconut.",
    de: "Vor dem Ramadan treffen sich Familien auf den Malediven zum Maahefun, einem Festessen mit Fisch und Kokosnuss.",
  },
  Mumbai: {
    en: "In Ramadan the food stalls around Mohammed Ali Road stay busy until late at night.",
    de: "Im Ramadan wird an den Essensständen rund um die Mohammed Ali Road bis tief in die Nacht gekocht.",
  },
  Karachi: {
    en: "When the sun sets in Ramadan, volunteers hand dates and water to drivers who are stuck in traffic.",
    de: "Geht im Ramadan die Sonne unter, reichen Freiwillige Datteln und Wasser in die Autos, die noch im Stau stehen.",
  },
  Astana: {
    en: "In Kazakhstan children go from door to door in Ramadan and sing good wishes. The songs are called zharapazan.",
    de: "In Kasachstan ziehen Kinder im Ramadan von Tür zu Tür und singen gute Wünsche. Die Lieder heißen Scharapasan.",
  },
  Tashkent: {
    en: "In Ramadan children sing at their neighbours' doors and get sweets in return.",
    de: "Im Ramadan singen Kinder an den Türen der Nachbarn und bekommen dafür Süßigkeiten.",
  },
  Samarkand: {
    en: "The shared evening meal of Ramadan has been UNESCO heritage since 2023. Uzbekistan was one of four countries behind it.",
    de: "Das gemeinsame Abendessen im Ramadan zählt seit 2023 zum UNESCO-Kulturerbe. Usbekistan hat es mit vorgeschlagen.",
  },
  Kabul: {
    en: "Bolani, a flatbread with potatoes or leeks inside, is a favourite for the evening meal in Ramadan.",
    de: "Zum Abendessen im Ramadan gibt es oft Bolani, ein Fladenbrot mit einer Füllung aus Kartoffeln oder Lauch.",
  },
  Tehran: {
    en: "In Ramadan the pastry shops are full of zoolbia and bamieh, fried sweets soaked in syrup.",
    de: "Im Ramadan liegen in den Konditoreien überall Zoolbia und Bamieh, frittiertes Gebäck in Sirup.",
  },
  Baku: {
    en: "The shared evening meal of Ramadan has been UNESCO heritage since 2023. Azerbaijan was one of four countries behind it.",
    de: "Das gemeinsame Abendessen im Ramadan zählt seit 2023 zum UNESCO-Kulturerbe. Aserbaidschan hat es mit vorgeschlagen.",
  },
  // Arabia and the Middle East
  Muscat: {
    en: "On the 14th evening of Ramadan children in Oman go from door to door singing and collect sweets: Qaranqasho.",
    de: "Am 14. Abend des Ramadan ziehen Kinder in Oman singend von Tür zu Tür und sammeln Süßes: Qaranqasho.",
  },
  Dubai: {
    en: "High up in the Burj Khalifa people break their fast two or three minutes later, because they still see the sun.",
    de: "Hoch oben im Burj Khalifa endet das Fasten zwei bis drei Minuten später, denn von dort sieht man die Sonne noch.",
  },
  "Abu Dhabi": {
    en: "The Sheikh Zayed Grand Mosque serves around 30,000 free evening meals a day in Ramadan.",
    de: "Die Scheich-Zayid-Moschee gibt im Ramadan jeden Abend rund 30.000 kostenlose Essen aus.",
  },
  Doha: {
    en: "At Souq Waqif, the old market, a cannon announces sunset on Ramadan evenings.",
    de: "Auf dem alten Markt Souq Waqif verkündet an Ramadanabenden eine Kanone den Sonnenuntergang.",
  },
  Manama: {
    en: "Bahrain has announced sunset in Ramadan with a cannon shot since the 1930s.",
    de: "In Bahrain verkündet seit den 1930er-Jahren ein Kanonenschuss den Sonnenuntergang im Ramadan.",
  },
  "Kuwait City": {
    en: "The cannon at Naif Palace announces sunset in Ramadan, live on radio and television.",
    de: "Die Kanone am Naif-Palast verkündet im Ramadan den Sonnenuntergang, live in Radio und Fernsehen.",
  },
  Baghdad: {
    en: "On Ramadan evenings people play mheibes: one team hides a ring in a fist, the other has to find it.",
    de: "An Ramadanabenden spielt man hier Mheibes: Ein Team versteckt einen Ring in der Faust, das andere muss ihn finden.",
  },
  Mecca: {
    en: "Until 2014 a cannon on a hill above the city announced sunset in Ramadan. Now loudspeakers do it.",
    de: "Bis 2014 verkündete im Ramadan eine Kanone auf einem Berg über der Stadt den Sonnenuntergang. Heute tun das Lautsprecher.",
  },
  Medina: {
    en: "In 2015 the sunset cannon of Ramadan returned to Medina after a break of 22 years.",
    de: "Nach 22 Jahren Pause kehrte 2015 die Kanone nach Medina zurück, die im Ramadan den Sonnenuntergang verkündet.",
  },
  Damascus: {
    en: "Before sunset in Ramadan street sellers fry na’em, a crisp flatbread with date or grape syrup.",
    de: "Vor dem Sonnenuntergang backen Straßenhändler im Ramadan Naem, ein knuspriges Fladenbrot mit Dattel- oder Traubensirup.",
  },
  Amman: {
    en: "The sweet of Ramadan in Jordan is qatayef, a small pancake folded over nuts or cheese.",
    de: "Die Süßigkeit des Ramadan heißt in Jordanien Qatayef: kleine Pfannkuchen, gefüllt mit Nüssen oder Käse.",
  },
  Beirut: {
    en: "In Ramadan the army fires one blank shot at dawn and one at sunset, for everyone to hear.",
    de: "Im Ramadan feuert die Armee zur Morgendämmerung und zum Sonnenuntergang je einen Salutschuss ab, den alle hören.",
  },
  // Africa and its islands
  "Addis Ababa": {
    en: "Once in Ramadan thousands of people sit down together for an evening meal on Meskel Square.",
    de: "Einmal im Ramadan setzen sich auf dem Meskel-Platz Tausende Menschen gemeinsam zum Abendessen.",
  },
  Mogadishu: {
    en: "The evening meal of Ramadan is called afur here. Sambuus, filled pastry triangles, are part of it.",
    de: "Das Abendessen im Ramadan heißt hier Afur. Dazu gehören Sambuus, gefüllte Teigdreiecke.",
  },
  Khartoum: {
    en: "In Sudan many people eat on mats in the street on Ramadan evenings and invite everyone who comes past.",
    de: "Im Sudan essen viele an Ramadanabenden auf Matten vor dem Haus und laden alle ein, die vorbeikommen.",
  },
  Cairo: {
    en: "The fanous, the coloured lantern of Ramadan, comes from Cairo. You are lighting them all around the world.",
    de: "Der Fanus, die bunte Laterne des Ramadan, stammt aus Kairo. Du zündest ihn gerade rund um die Welt an.",
  },
  "Cape Town": {
    en: "Before Ramadan the maankykers, or moon watchers, stand by the sea and look for the new crescent.",
    de: "Vor dem Ramadan stehen die Maankykers, die Mondgucker, am Meer und halten Ausschau nach der neuen Mondsichel.",
  },
  Tripoli: {
    en: "In 2023 the sunset cannon of Ramadan returned to Tripoli. It had been silent since the 1970s.",
    de: "2023 kehrte die Ramadankanone nach Tripolis zurück. Sie hatte seit den 1970er-Jahren geschwiegen.",
  },
  Tunis: {
    en: "On Ramadan evenings concerts fill the old town of Tunis. The Festival de la Médina goes back to the 1980s.",
    de: "An Ramadanabenden erklingen in der Altstadt Konzerte. Das Festival de la Médina gibt es seit den 1980er-Jahren.",
  },
  Algiers: {
    en: "On Ramadan evenings women in Algiers traditionally meet for the bouqala, a game with short poems.",
    de: "An Ramadanabenden treffen sich Frauen in Algier traditionell zur Bouqala, einem Spiel mit kurzen Gedichten.",
  },
  Kano: {
    en: "From the tenth day of Ramadan children traditionally dress up and act out funny scenes: tashe.",
    de: "Ab dem zehnten Tag des Ramadan verkleiden sich Kinder traditionell und spielen lustige Szenen vor: Tashe.",
  },
  Bamako: {
    en: "From the tenth evening of Ramadan children in Mali put on masks and dance for small gifts: yogoro.",
    de: "Ab dem zehnten Abend des Ramadan setzen Kinder in Mali Masken auf und tanzen für kleine Gaben: Yogoro.",
  },
  Casablanca: {
    en: "Before dawn in Ramadan the nafar walks through Morocco’s old towns and wakes people with a long horn.",
    de: "Vor dem Morgengrauen zieht im Ramadan der Nafar durch Marokkos Altstädte und weckt die Leute mit einem langen Horn.",
  },
  Dakar: {
    en: "Ndogou is the name for the evening meal of Ramadan. Many people share it with drivers and passers-by.",
    de: "Ndogou heißt hier das Abendessen im Ramadan. Viele teilen es mit Autofahrern und Leuten auf der Straße.",
  },
  Freetown: {
    en: "In the 20th century Freetown marked the end of Ramadan with a night parade of huge lanterns on wheels.",
    de: "Im 20. Jahrhundert feierte Freetown das Ende des Ramadan mit einem Nachtumzug riesiger Laternen auf Rädern.",
  },
  Nouakchott: {
    en: "Ramadan evenings traditionally start with zrig, milk with water and sugar, and go on with three glasses of mint tea.",
    de: "Traditionell gibt es an Ramadanabenden zuerst Zrig, Milch mit Wasser und Zucker, und danach drei Gläser Minztee.",
  },
  // Europe
  Kazan: {
    en: "Since 2011 thousands have met in Kazan for one big evening meal in Ramadan, for years even in the stadium.",
    de: "Seit 2011 treffen sich in Kasan im Ramadan Tausende zu einem großen Abendessen, jahrelang sogar im Stadion.",
  },
  Istanbul: {
    en: "In Ramadan messages made of lights hang between the minarets. This art, mahya, is about 400 years old.",
    de: "Im Ramadan hängen Botschaften aus Lichtern zwischen den Minaretten. Diese Kunst, Mahya, ist rund 400 Jahre alt.",
  },
  Tirana: {
    en: "In Albania drummers play the lodra, a drum with two heads, to announce the start and end of each day’s fast.",
    de: "In Albanien kündigen Trommler mit der Lodra, einer Trommel mit zwei Fellen, Anfang und Ende des Fastentags an.",
  },
  Sarajevo: {
    en: "At sunset in Ramadan a cannon is fired from the Yellow Fortress and the lamps on the minarets light up.",
    de: "Zum Sonnenuntergang im Ramadan donnert die Kanone auf der Gelben Festung, und an den Minaretten gehen Lampen an.",
  },
  Tromsø: {
    en: "In summer the sun does not set here for weeks. In such a Ramadan the mosque went by the times of Mecca.",
    de: "Im Sommer geht die Sonne hier wochenlang nicht unter. In so einem Ramadan hielt sich die Moschee an die Zeiten von Mekka.",
  },
  Frankfurt: {
    en: "In 2024 Frankfurt became the first German city to hang up street lights for Ramadan.",
    de: "Frankfurt hängte 2024 als erste deutsche Stadt eine Festbeleuchtung zum Ramadan auf.",
  },
  London: {
    en: "Since 2023 thousands of lights have shone above Coventry Street in the West End in Ramadan.",
    de: "Seit 2023 leuchten im Ramadan Tausende Lichter über der Coventry Street im West End.",
  },
  Madrid: {
    en: "Spain lies as far west as Britain but keeps Central European Time. By the clock the sun sets late here.",
    de: "Spanien liegt so weit westlich wie Großbritannien, hat aber mitteleuropäische Zeit. Deshalb ist es abends lange hell.",
  },
  Reykjavík: {
    en: "When Ramadan falls in June, people in Reykjavík fast for around 21 hours a day.",
    de: "Fällt der Ramadan in den Juni, dauert das Fasten in Reykjavík rund 21 Stunden am Tag.",
  },
  // The Americas
  "Port of Spain": {
    en: "In Trinidad and Tobago the end of Ramadan is a public holiday.",
    de: "In Trinidad und Tobago ist das Ende des Ramadan ein gesetzlicher Feiertag.",
  },
  "New York": {
    en: "In 2007 the Empire State Building glowed green for the end of Ramadan for the first time.",
    de: "2007 leuchtete das Empire State Building zum ersten Mal zum Ende des Ramadan grün.",
  },
};
FACTS.Almaty = FACTS.Astana;

/** Cities with a story come up a little more often. */
export const STORIED: ReadonlySet<string> = new Set(Object.keys(FACTS));

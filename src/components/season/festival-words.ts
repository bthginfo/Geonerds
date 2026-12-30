import { adventCandles, daysToFeast, easterOf, feastOf, lastDayOf, lunarNewYearOf, newYearOf, type Season } from "@/lib/season";
import type { Locale } from "@/lib/types";
import { dateLocale } from "@/lib/utils";

/** The twelve animals of the lunar calendar, from the year 2020 on. */
const ANIMALS: Record<Locale, readonly string[]> = {
  de: ["Ratte", "Büffels", "Tigers", "Hasen", "Drachen", "Schlange", "Pferdes", "Ziege", "Affen", "Hahns", "Hundes", "Schweins"],
  en: ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"],
};
/** "Year of the Goat", in German "Jahr der Ziege" but "Jahr des Tigers". */
export function yearOfThe(year: number, locale: Locale): string {
  const index = (((year - 2020) % 12) + 12) % 12, animal = ANIMALS[locale][index];
  return locale === "de" ? `Jahr ${["Ratte", "Schlange", "Ziege"].includes(animal) ? "der" : "des"} ${animal}` : `Year of the ${animal}`;
}

const until = (days: number, name: { de: string; en: string }, de: boolean) => (days === 1
  ? de ? `Morgen ist ${name.de}` : `Tomorrow is ${name.en}`
  : de ? `Noch ${days} Tage bis ${name.de}` : `${days} days until ${name.en}`);

/** The line above the title of the home page. */
export function seasonGreeting(season: Season | null, today: Date, locale: Locale): string | null {
  const de = locale === "de";
  if (!season) return null;
  const left = daysToFeast(season, today);
  // A preview months before the festival greets as on the day itself.
  const soon = left > 0 && left < 15;
  switch (season) {
    case "holiday": return de ? "Frohe Feiertage" : "Happy holidays";
    case "newyear":
      // Before midnight a wish for the way into the new year, afterwards the year itself.
      if (today.getMonth() === 0) return de ? `Frohes neues Jahr ${newYearOf(today)}` : `Happy New Year ${newYearOf(today)}`;
      return de ? "Guten Rutsch" : "Happy New Year's Eve";
    case "lunar": {
      const first = lunarNewYearOf(feastOf("lunar", today)[1].getFullYear()) ?? today, animal = yearOfThe(first.getFullYear(), locale);
      if (soon) return de ? `Bald beginnt das ${animal}` : `The ${animal} begins soon`;
      if (left <= -15) return de ? "Heute ist Laternenfest" : "Happy Lantern Festival";
      return de ? `Frohes neues Jahr, ${animal}` : `Happy New Year, ${animal}`;
    }
    case "ramadan": {
      const eid = feastOf("ramadan", today)[1];
      // Eid is the last but one day of the feast days.
      return today >= new Date(eid.getFullYear(), eid.getMonth(), eid.getDate() - 1) ? "Eid Mubarak" : "Ramadan Kareem";
    }
    case "valentine": return soon ? until(left, { de: left === 1 ? "Valentinstag" : "zum Valentinstag", en: "Valentine’s Day" }, de) : de ? "Alles Liebe zum Valentinstag" : "Happy Valentine’s Day";
    case "holi": return soon ? until(left, { de: "Holi", en: "Holi" }, de) : "Happy Holi";
    case "easter": return soon && left > 3 ? until(left, { de: "Ostern", en: "Easter" }, de) : de ? "Frohe Ostern" : "Happy Easter";
    case "april": return de ? "Heute steht die Welt kopf" : "The world is upside down today";
    case "midsummer": return de ? "Schönen Mittsommer" : "Happy Midsummer";
    case "diwali": return soon ? until(left, { de: "Diwali", en: "Diwali" }, de) : de ? "Frohes Diwali" : "Happy Diwali";
    case "halloween": return soon ? until(left, { de: "Halloween", en: "Halloween" }, de) : "Happy Halloween";
    case "advent": {
      const candles = adventCandles(today);
      if (today.getDay() === 0 && today.getMonth() === 11 && candles) return de ? `Einen schönen ${candles}. Advent` : `Happy ${["first", "second", "third", "fourth"][candles - 1]} Sunday of Advent`;
      return today.getMonth() === 11 && today.getDate() < 24 ? until(24 - today.getDate(), { de: "Heiligabend", en: "Christmas Eve" }, de) : de ? "Schöne Adventszeit" : "Happy Advent";
    }
  }
}

/** "Bis 11. März": the last day on which the games of a festival are listed. */
export function untilWhen(season: Season, now: Date, locale: Locale): string {
  const last = lastDayOf(season, now), monday = easterOf(last.getFullYear());
  monday.setDate(monday.getDate() + 1);
  if (season === "easter" && last.getTime() === monday.getTime()) return locale === "de" ? "Bis Ostermontag" : "Until Easter Monday";
  return `${locale === "de" ? "Bis" : "Until"} ${new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "long" }).format(last)}`;
}

/** What is being celebrated, in two or three sentences. The shelf of a single festive game has room for it. */
export function festivalStory(season: Season, now: Date, locale: Locale): string | null {
  const de = locale === "de", [first, last] = feastOf(season, now);
  const date = (day: Date) => new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "long" }).format(day);
  switch (season) {
    case "lunar": {
      const start = lunarNewYearOf(last.getFullYear()) ?? last;
      return de
        ? `Am ${date(start)} beginnt das ${yearOfThe(start.getFullYear(), "de")}. China, Vietnam, Korea und viele andere feiern mit der ganzen Familie, deshalb sind Hunderte Millionen Menschen unterwegs nach Hause. Der Tag richtet sich nach dem Neumond und liegt zwischen dem 21. Januar und dem 20. Februar.`
        : `The ${yearOfThe(start.getFullYear(), "en")} begins on ${date(start)}. China, Vietnam, Korea and many others celebrate with the whole family, so hundreds of millions of people travel home. The day follows the new moon and falls between 21 January and 20 February.`;
    }
    case "ramadan": {
      const eid = new Date(last.getFullYear(), last.getMonth(), last.getDate() - 1);
      return de
        ? `Im Ramadan fasten Musliminnen und Muslime von der Morgendämmerung bis zum Sonnenuntergang. Der islamische Kalender folgt dem Mond, darum beginnt der Monat jedes Jahr rund elf Tage früher. Das Fest danach, Eid al-Fitr, ist voraussichtlich am ${date(eid)}. Entscheidend ist, wann die Mondsichel zu sehen ist.`
        : `During Ramadan, Muslims fast from dawn until sunset. The Islamic calendar follows the moon, so the month starts about eleven days earlier every year. The feast after it, Eid al-Fitr, is expected on ${date(eid)}. What counts is when the crescent is seen.`;
    }
    case "valentine": return de
      ? "Am 14. Februar feiert man die Liebe, und nicht überall gleich: In Japan schenken Frauen den Männern Schokolade und bekommen einen Monat später etwas zurück. In Finnland und Estland ist es der Tag der Freundschaft."
      : "Love is celebrated on 14 February, but not everywhere in the same way: in Japan women give chocolate to men and get something back a month later. In Finland and Estonia it is the day of friendship.";
    case "holi": return de
      ? `Holi begrüßt den Frühling, vor allem in Indien und Nepal. Am Abend vorher brennen Feuer, am Tag darauf (${date(first)}, in manchen Gegenden einen Tag früher oder später) fliegen Farbpulver und Wasser. Das Fest folgt dem Vollmond, darum wandert es durch den März.`
      : `Holi welcomes spring, above all in India and Nepal. Fires burn the evening before, and the next day (${date(first)}, in some regions a day earlier or later) coloured powder and water fly. The festival follows the full moon, so it moves around in March.`;
    case "april": return de
      ? "Niemand weiß sicher, woher der Brauch kommt. In Frankreich und Italien klebt man anderen heimlich Papierfische auf den Rücken und ruft „Aprilfisch!“. In England zählt ein Scherz nur bis zum Mittag."
      : "Nobody knows for certain where the custom comes from. In France and Italy people secretly stick paper fish on each other’s backs and shout “April fish!”. In England a prank only counts until noon.";
    case "midsummer": return de
      ? `Um den 21. Juni steht die Sonne im Norden am längsten am Himmel. Schweden feiert am Freitag zwischen dem 19. und dem 25. Juni, dieses Mal am ${date(first)}: mit Blumenkränzen, Tanz um die Mittsommerstange und den ersten Kartoffeln des Jahres. Auf der Südhalbkugel ist jetzt Winteranfang.`
      : `Around 21 June the sun stays up longest in the north. Sweden celebrates on the Friday between 19 and 25 June, this time on ${date(first)}: with flower wreaths, dancing around the maypole and the first potatoes of the year. In the southern hemisphere winter is just beginning.`;
    case "diwali": return de
      ? `Diwali ist das Lichterfest der Hindus, auch Sikhs und Jains feiern es. In der dunkelsten Nacht des Monats, bei Neumond (${date(first)}), stehen in Fenstern und auf Treppen kleine Öllampen, die Diyas. Vor den Türen liegen Muster aus farbigem Pulver.`
      : `Diwali is the Hindu festival of lights, celebrated by Sikhs and Jains too. On the darkest night of the month, at new moon (${date(first)}), small oil lamps called diyas stand in windows and on stairs. Patterns of coloured powder lie at the doors.`;
    case "halloween": return de
      ? "Der Name kommt von All Hallows’ Eve, dem Abend vor Allerheiligen. Viele Bräuche stammen aus Irland, wo man früher Gesichter in Rüben schnitzte. Auswanderer nahmen sie mit nach Nordamerika, und dort wurde aus der Rübe der Kürbis."
      : "The name comes from All Hallows’ Eve, the evening before All Saints’ Day. Many customs are from Ireland, where faces used to be carved into turnips. Emigrants took them to North America, and there the turnip became a pumpkin.";
    case "advent": return de
      ? "Advent heißt Ankunft: die vier Wochen vor Weihnachten. Den ersten Adventskranz hängte Johann Hinrich Wichern 1839 in Hamburg auf. Den gedruckten Kalender machte der Münchner Verleger Gerhard Lang Anfang des 20. Jahrhunderts bekannt."
      : "Advent means arrival: the four weeks before Christmas. Johann Hinrich Wichern hung up the first Advent wreath in Hamburg in 1839. The printed calendar became popular in the early 20th century through Gerhard Lang, a publisher in Munich.";
    case "holiday": return de
      ? "An Weihnachten feiern Christen die Geburt Jesu. Geschenke gibt es aber nicht überall am selben Tag: in Deutschland an Heiligabend, in Großbritannien am Morgen danach und in Spanien meist erst am 6. Januar. In Serbien und Georgien feiert man Weihnachten am 7. Januar."
      : "At Christmas, Christians celebrate the birth of Jesus. But presents do not come on the same day everywhere: on Christmas Eve in Germany, the next morning in Britain and usually not until 6 January in Spain. Serbia and Georgia celebrate Christmas on 7 January.";
    default: return null;
  }
}

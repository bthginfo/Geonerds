/** Festive looks and games. Each comes back every year by itself, by the visitor's own calendar. */
export const SEASONS = ["holiday", "newyear", "lunar", "ramadan", "valentine", "holi", "easter", "april", "midsummer", "diwali", "halloween", "advent"] as const;
export type Season = (typeof SEASONS)[number];

type Days = readonly [first: Date, last: Date];
interface Run {
  /** The games are on the home page. */
  games: Days;
  /** The site may wear the look. */
  look: Days;
  /** The feast itself. */
  feast: Days;
}

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);
const later = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Easter Sunday of the western churches (method of Meeus, Jones and Butcher). */
export function easterOf(year: number): Date {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return day(year, Math.floor(n / 31), (n % 31) + 1);
}

/** Midsummer Eve in Sweden: the Friday between 19 and 25 June. */
export function midsummerOf(year: number): Date {
  return day(year, 6, 19 + ((5 - day(year, 6, 19).getDay() + 7) % 7));
}

/*
 * Feasts that follow the moon, as month and day from 2027 to 2050. A test asks
 * for more years as soon as fewer than ten are left.
 *
 * Lunar New Year: calendar of the Hong Kong Observatory. Ramadan and Eid:
 * Umm al-Qura calendar of Saudi Arabia; where people wait for the crescent it
 * can be a day later. Holi and Diwali: worked out from the phases of the moon
 * and compared with published tables; regions can differ by a day.
 */
export const MOON_YEARS = { first: 2027, last: 2050 };
const LUNAR = "0206 0126 0213 0203 0123 0211 0131 0219 0208 0128 0215 0204 0124 0212 0201 0122 0210 0130 0217 0206 0126 0214 0202 0123";
const HOLI = "0322 0311 0301 0320 0309 0327 0316 0305 0324 0312 0302 0321 0311 0329 0318 0307 0326 0314 0303 0322 0312 0301 0319 0309";
const DIWALI = "1029 1017 1105 1026 1114 1102 1022 1110 1030 1019 1107 1027 1115 1104 1024 1112 1101 1020 1108 1028 1018 1105 1026 1114";
/** First day of Ramadan and first day of Eid. The month moves through the year, so 2030 has it twice. */
const RAMADAN = "20270208 20270309 20280128 20280226 20290116 20290214 20300105 20300204 20301226 20310124 20311216 20320114 20321204 20330103 20331123 20331223 20341112 20341212 20351101 20351201 20361021 20361119 20371010 20371109 20380930 20381029 20390919 20391019 20400908 20401007 20410828 20410927 20420817 20420916 20430806 20430905 20440726 20440824 20450716 20450814 20460705 20460804 20470625 20470724 20480613 20480713 20490602 20490702 20500522 20500621";

const fromTable = (table: string, year: number): Date[] => {
  const entry = table.split(" ")[year - MOON_YEARS.first];
  return entry ? [day(year, Number(entry.slice(0, 2)), Number(entry.slice(2)))] : [];
};
export const lunarNewYearOf = (year: number): Date | null => fromTable(LUNAR, year)[0] ?? null;
export const ramadans: readonly { start: Date; eid: Date }[] = RAMADAN.split(" ").map((text) => day(Number(text.slice(0, 4)), Number(text.slice(4, 6)), Number(text.slice(6))))
  .reduce<{ start: Date; eid: Date }[]>((list, date, index, all) => (index % 2 ? list : [...list, { start: date, eid: all[index + 1] }]), []);

/**
 * When everything runs, for every feast that begins in a given year.
 *
 * A new festival needs a name in SEASONS, its days here, its look in
 * src/app/season.css and hero-sky.tsx, its words in src/components/season and
 * its games in src/games/categories.ts.
 */
const CALENDAR: { [S in Season]: (year: number) => Run[] } = {
  holiday: (year) => [{ games: [day(year, 12, 20), day(year, 12, 30)], look: [day(year, 12, 20), day(year, 12, 30)], feast: [day(year, 12, 24), day(year, 12, 26)] }],
  newyear: (year) => [{ games: [day(year, 12, 31), day(year + 1, 1, 2)], look: [day(year, 12, 31), day(year + 1, 1, 2)], feast: [day(year, 12, 31), day(year + 1, 1, 1)] }],
  // People travel home in the weeks before; the Lantern Festival closes it on the fifteenth day.
  lunar: (year) => fromTable(LUNAR, year).map((first) => ({ games: [later(first, -7), later(first, 14)], look: [later(first, -3), later(first, 14)], feast: [later(first, -1), later(first, 2)] })),
  ramadan: (year) => ramadans.filter(({ start }) => start.getFullYear() === year).map(({ start, eid }) => ({ games: [later(start, -1), later(eid, 2)], look: [later(start, -1), later(eid, 2)], feast: [start, later(eid, 1)] })),
  valentine: (year) => [{ games: [day(year, 2, 7), day(year, 2, 15)], look: [day(year, 2, 12), day(year, 2, 14)], feast: [day(year, 2, 14), day(year, 2, 14)] }],
  holi: (year) => fromTable(HOLI, year).map((date) => ({ games: [later(date, -3), later(date, 3)], look: [later(date, -1), later(date, 1)], feast: [date, date] })),
  // From the Saturday before Palm Sunday to Easter Monday.
  easter: (year) => { const sunday = easterOf(year); return [{ games: [later(sunday, -8), later(sunday, 1)], look: [later(sunday, -8), later(sunday, 1)], feast: [sunday, later(sunday, 1)] }]; },
  // The site itself only plays its trick on the day, and not at all when that is Easter Sunday or Monday.
  april: (year) => { const first = day(year, 4, 1), sunday = easterOf(year), easter = first >= sunday && first <= later(sunday, 1); return [{ games: [day(year, 3, 31), day(year, 4, 4)], look: [first, easter ? later(first, -1) : first], feast: [first, first] }]; },
  // From the days of the solstice to the Sunday after Midsummer Eve, but at least to St John's Day.
  midsummer: (year) => { const eve = midsummerOf(year), days: Days = [day(year, 6, 19), later(eve, 2) > day(year, 6, 24) ? later(eve, 2) : day(year, 6, 24)]; return [{ games: days, look: days, feast: [eve, later(eve, 1)] }]; },
  diwali: (year) => fromTable(DIWALI, year).map((date) => ({ games: [later(date, -4), later(date, 3)], look: [later(date, -2), later(date, 2)], feast: [date, date] })),
  halloween: (year) => [{ games: [day(year, 10, 22), day(year, 11, 1)], look: [day(year, 10, 25), day(year, 10, 31)], feast: [day(year, 10, 31), day(year, 10, 31)] }],
  // The calendar stays until the end of the Christmas days, so that missed doors can still be opened.
  advent: (year) => [{ games: [day(year, 12, 1), day(year, 12, 30)], look: [day(year, 12, 1), day(year, 12, 19)], feast: [day(year, 12, 1), day(year, 12, 24)] }],
};

/** 20270328 for 28 March 2027, so that days can be compared. */
const stamp = (date: Date) => date.getFullYear() * 10_000 + (date.getMonth() + 1) * 100 + date.getDate();
const within = (today: number, [first, last]: Days) => today >= stamp(first) && today <= stamp(last);
const daysBetween = (from: Date, to: Date) => Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 864e5);
/** Days between a date and the feast; 0 while it is being celebrated. */
const away = (now: Date, [first, last]: Days) => Math.max(0, daysBetween(now, first), daysBetween(last, now));

/** Every run of a season that touches the year of the date; New Year begins in one year and ends in the next. */
const runsAround = (season: Season, now: Date) => [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].flatMap((year) => CALENDAR[season](year));

/** The feast that is nearest comes first. Of two on the same day it is the one that began later, or else the shorter one. */
function running(now: Date, days: "look" | "games") {
  const today = stamp(now);
  return SEASONS.flatMap((season) => runsAround(season, now).filter((run) => within(today, run[days])).map((run) => ({ season, run })))
    .sort((a, b) => away(now, a.run.feast) - away(now, b.run.feast) || stamp(b.run[days][0]) - stamp(a.run[days][0]) || daysBetween(...a.run.feast) - daysBetween(...b.run.feast));
}

/** The look of the site on a day. */
export const seasonAt = (now: Date): Season | null => running(now, "look")[0]?.season ?? null;

/** Every festival with games on a day. The one that sets the look leads. */
export function festivalsAt(now: Date): Season[] {
  const look = seasonAt(now), all = running(now, "games").map((entry) => entry.season);
  return look && all.includes(look) ? [look, ...all.filter((season) => season !== look)] : all;
}

/** The run that is on, or else the next one. */
function currentRun(season: Season, now: Date): Run {
  const runs = [...runsAround(season, now), ...CALENDAR[season](now.getFullYear() + 2)].sort((a, b) => stamp(a.games[0]) - stamp(b.games[0]));
  // Past the last year of the tables the last known days have to do.
  return runs.find((run) => stamp(run.games[1]) >= stamp(now)) ?? runs.at(-1) ?? CALENDAR[season](MOON_YEARS.last).at(-1)!;
}
/** The last day on which the games of a season are listed. */
export const lastDayOf = (season: Season, now: Date): Date => currentRun(season, now).games[1];
/** First and last day of the feast itself, this time or the next. */
export const feastOf = (season: Season, now: Date): Days => currentRun(season, now).feast;
/** Whole days until the feast begins, negative once it has begun. */
export const daysToFeast = (season: Season, now: Date): number => daysBetween(now, feastOf(season, now)[0]);

/** Whole days until Easter Sunday of this year, negative afterwards. */
export const daysToEaster = (now: Date): number => daysBetween(now, easterOf(now.getFullYear()));

/** The year people are about to celebrate, or have just started celebrating. */
export function newYearOf(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

/** How many candles burn on the Advent wreath: one for each of the four Sundays before Christmas. */
export function adventCandles(now: Date): number {
  const eve = new Date(now.getFullYear(), 11, 24), fourth = 24 - eve.getDay();
  const today = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(now.getFullYear(), 11, 1).getTime()) / 864e5) + 1;
  return [fourth - 21, fourth - 14, fourth - 7, fourth].filter((sunday) => sunday <= today).length;
}

/** `?season=easter` (or any other season) shows a look before its time, `?season=off` hides it. */
export function previewSeason(search: string): Season | null | undefined {
  const value = new URLSearchParams(search).get("season");
  return value === "off" ? null : SEASONS.find((season) => season === value);
}

/** The looks of some years, one after the other: first day, last day, season. */
function looksOf(first: number, last: number): [number, number, number][] {
  const list: [number, number, number][] = [];
  for (let date = day(first, 1, 1); date.getFullYear() <= last; date = later(date, 1)) {
    const season = seasonAt(date), index = season ? SEASONS.indexOf(season) : -1, open = list.at(-1);
    if (index < 0) continue;
    if (open && open[2] === index && open[1] === stamp(later(date, -1))) open[1] = stamp(date); else list.push([stamp(date), stamp(date), index]);
  }
  return list;
}

/**
 * Runs before the first paint, so the page never flashes its everyday look.
 * Whoever has turned the decoration off gets no look at all.
 * It carries the days of the coming years as a list; should a build ever get
 * older than that, SeasonSync still sets the right look a moment later.
 */
export function seasonScript(built = new Date().getFullYear()): string {
  return `(function(){var r=document.documentElement,s="";try{var t=new Date(),d=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate(),n=${JSON.stringify(SEASONS)},p=(/[?&]season=(${SEASONS.join("|")}|off)(?:&|$)/.exec(location.search)||[])[1],f=${JSON.stringify(looksOf(built, built + 4))}.filter(function(c){return d>=c[0]&&d<=c[1]})[0];s=p?p==="off"?"":p:f?n[f[2]]:"";var g=JSON.parse(localStorage.getItem("geonerds-settings")||"{}");if(g.state&&g.state.festive===false)s=""}catch(e){}if(s)r.dataset.season=s;else delete r.dataset.season})()`;
}

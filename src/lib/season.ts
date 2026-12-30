/** Festive looks and games. Each comes back every year by itself, by the visitor's own calendar. */
export const SEASONS = ["holiday", "newyear", "easter"] as const;
export type Season = (typeof SEASONS)[number];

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

/**
 * First and last day of every season that begins in a given year. If two of
 * them overlap, the one further up wins.
 *
 * A new festival needs a name in SEASONS, its days here, its look in
 * globals.css and hero-sky.tsx, and its games in src/games/categories.ts.
 */
const CALENDAR: { [S in Season]: (year: number) => [first: Date, last: Date] } = {
  holiday: (year) => [day(year, 12, 20), day(year, 12, 30)],
  newyear: (year) => [day(year, 12, 31), day(year + 1, 1, 2)],
  // From the Saturday before Palm Sunday to Easter Monday.
  easter: (year) => [later(easterOf(year), -8), later(easterOf(year), 1)],
};

/** 20270328 for 28 March 2027, so that days can be compared. */
const stamp = (date: Date) => date.getFullYear() * 10_000 + (date.getMonth() + 1) * 100 + date.getDate();

export function seasonAt(now: Date): Season | null {
  const today = stamp(now), year = now.getFullYear();
  // New Year's look begins in one year and ends in the next.
  return SEASONS.find((season) => [year - 1, year].some((start) => { const [first, last] = CALENDAR[season](start); return today >= stamp(first) && today <= stamp(last); })) ?? null;
}

/** Whole days until Easter Sunday of this year, negative afterwards. */
export function daysToEaster(now: Date): number {
  const sunday = easterOf(now.getFullYear());
  return Math.round((Date.UTC(sunday.getFullYear(), sunday.getMonth(), sunday.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}

/** The year people are about to celebrate, or have just started celebrating. */
export function newYearOf(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

/** `?season=easter` (or any other season) shows a look before its time, `?season=off` hides it. */
export function previewSeason(search: string): Season | null | undefined {
  const value = new URLSearchParams(search).get("season");
  return value === "off" ? null : SEASONS.find((season) => season === value);
}

/**
 * Runs before the first paint, so the page never flashes its everyday look.
 * It carries the days of the coming years as a list; should a build ever get
 * older than that, SeasonSync still sets the right look a moment later.
 */
export function seasonScript(built = new Date().getFullYear()): string {
  const days = SEASONS.flatMap((season) => Array.from({ length: 12 }, (_, i) => { const [first, last] = CALENDAR[season](built - 1 + i); return [stamp(first), stamp(last), SEASONS.indexOf(season)]; }));
  return `(function(){try{var r=document.documentElement,t=new Date(),d=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate(),n=${JSON.stringify(SEASONS)},p=(/[?&]season=(${SEASONS.join("|")}|off)(?:&|$)/.exec(location.search)||[])[1],f=${JSON.stringify(days)}.filter(function(c){return d>=c[0]&&d<=c[1]})[0],s=p?p==="off"?"":p:f?n[f[2]]:"";if(s)r.dataset.season=s;else delete r.dataset.season;var g=JSON.parse(localStorage.getItem("geonerds-settings")||"{}");if(g.state&&g.state.festive===false)r.dataset.deco="off"}catch(e){}})()`;
}

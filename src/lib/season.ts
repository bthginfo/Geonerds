/** Festive looks and games that come back every year, by the visitor's own calendar. */
export type Season = "holiday" | "newyear";

/** 20 to 30 December is holiday season, 31 December to 2 January is New Year. */
export function seasonAt(now: Date): Season | null {
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  if (day >= 1220 && day <= 1230) return "holiday";
  return day === 1231 || day <= 102 ? "newyear" : null;
}

/** The year people are about to celebrate, or have just started celebrating. */
export function newYearOf(now: Date): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}

/** `?season=holiday`, `?season=newyear` or `?season=off` shows a look before its time. */
export function previewSeason(search: string): Season | null | undefined {
  const value = new URLSearchParams(search).get("season");
  return value === "holiday" || value === "newyear" ? value : value === "off" ? null : undefined;
}

/**
 * Runs before the first paint, so the page never flashes its everyday look.
 * Same rules as seasonAt and previewSeason; season.test.ts keeps them in step.
 */
export const SEASON_SCRIPT = `(function(){try{var r=document.documentElement,n=new Date(),d=(n.getMonth()+1)*100+n.getDate(),p=(/[?&]season=(holiday|newyear|off)(?:&|$)/.exec(location.search)||[])[1],s=p?(p==="off"?"":p):d>=1220&&d<=1230?"holiday":d===1231||d<=102?"newyear":"";if(s)r.dataset.season=s;else delete r.dataset.season;var g=JSON.parse(localStorage.getItem("geonerds-settings")||"{}");if(g.state&&g.state.festive===false)r.dataset.deco="off"}catch(e){}})()`;

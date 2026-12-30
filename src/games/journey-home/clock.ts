/** Dinner is at eight in the evening; the clock counts half hours towards it. */
export const DINNER = 20;

export interface ClockTime { hour: number; minute: 0 | 30; /** Days before New Year's Eve. */ daysBefore: number }

/** The time so many half hours before dinner; negative means after it. */
export function clockTime(halvesLeft: number): ClockTime {
  const halves = DINNER * 2 - halvesLeft, day = Math.floor(halves / 48), rest = halves - day * 48;
  return { hour: Math.floor(rest / 2), minute: rest % 2 ? 30 : 0, daysBefore: day === 0 ? 0 : -day };
}

export const showClock = ({ hour, minute }: ClockTime): string => `${String(hour).padStart(2, "0")}:${minute ? "30" : "00"}`;

/** The clock while the train is rolling: half hours may be broken, five minutes are the smallest step. */
export function runningClock(halvesLeft: number): string {
  const minutes = DINNER * 60 - Math.ceil(halvesLeft * 6 - 1e-6) * 5, rest = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(rest / 60)).padStart(2, "0")}:${String(rest % 60).padStart(2, "0")}`;
}
/** How dark it is outside, 0 to 1: dusk falls between five and eight in the evening, dawn comes between four and seven. */
export function duskAt(halvesLeft: number): number {
  const minutes = DINNER * 60 - halvesLeft * 30, hour = (((minutes % 1440) + 1440) % 1440) / 60;
  return hour < 4 || hour >= 20 ? 1 : hour < 7 ? (7 - hour) / 3 : hour < 17 ? 0 : (hour - 17) / 3;
}

import { useSyncExternalStore } from "react";

/** Answers below the globe, beside it, or beside it with little height (a phone held sideways, a small window). */
export type Layout = "below" | "beside" | "low";
const LOW = "(max-height: 499px) and (min-width: 560px), (max-height: 679px) and (min-width: 1024px)", BESIDE = "(min-width: 1024px) and (min-aspect-ratio: 11/10)";

const read = (): Layout => (window.matchMedia(LOW).matches ? "low" : window.matchMedia(BESIDE).matches ? "beside" : "below");
function subscribe(notify: () => void) {
  const queries = [LOW, BESIDE].map((query) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener("change", notify));
  return () => queries.forEach((query) => query.removeEventListener("change", notify));
}
export const useLayout = () => useSyncExternalStore(subscribe, read, (): Layout => "below");

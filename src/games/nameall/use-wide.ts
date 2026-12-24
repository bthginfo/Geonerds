import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => { const query = window.matchMedia("(min-width: 1024px)"); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); };

/** Room for two columns: what has been collected gets a panel of its own. */
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia("(min-width: 1024px)").matches, () => false);

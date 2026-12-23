"use client";

import { useEffect } from "react";
import { useSeason } from "@/hooks/use-season";
import { useSettings } from "@/store/settings";

/** Keeps the look on <html> up to date when an open tab passes midnight or the setting changes. */
export function SeasonSync() {
  const season = useSeason();
  const festive = useSettings((state) => state.festive);
  useEffect(() => {
    const root = document.documentElement;
    if (season) root.dataset.season = season; else delete root.dataset.season;
    if (festive) delete root.dataset.deco; else root.dataset.deco = "off";
  }, [season, festive]);
  return null;
}

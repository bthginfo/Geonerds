"use client";

import { useEffect } from "react";
import { useCandles, useSeason } from "@/hooks/use-season";
import { useSettings } from "@/store/settings";

/** Keeps the look on <html> up to date when an open tab passes midnight or the setting changes. */
export function SeasonSync() {
  const season = useSeason(), candles = useCandles();
  const festive = useSettings((state) => state.festive);
  useEffect(() => {
    const root = document.documentElement;
    if (season && festive) root.dataset.season = season; else delete root.dataset.season;
    if (candles) root.dataset.candles = String(candles); else delete root.dataset.candles;
  }, [season, festive, candles]);
  return null;
}

"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useSettings } from "@/store/settings";
import { usePathname } from "next/navigation";
import { translate } from "./messages";
import { germanTitle, showTitle, startLocale } from "./first-paint";
import { localeFromPath } from "./locale-path";
import type { Locale } from "@/lib/types";

interface I18nContextValue {
  locale: Locale;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  t: (key) => translate("en", key),
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const storedLocale = useSettings((s) => s.locale);
  // Avoid hydration mismatch: render English on first paint, then switch.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    try {
      // Read again: another tab may have written the choice since this one started.
      const start = startLocale(localStorage.getItem("geonerds-settings"), navigator.language);
      if (start !== useSettings.getState().locale) useSettings.getState().setLocale(start);
    } catch { /* Private mode: English until the visitor chooses. */ }
    setMounted(true);
  }, []);
  const pathname = usePathname();
  const pathLocale = localeFromPath(pathname);
  const locale: Locale = pathLocale ?? (mounted ? storedLocale : "en");

  // Opening a German URL is a language choice; keep it for pages without a prefix.
  useEffect(() => {
    if (pathLocale && useSettings.getState().locale !== pathLocale) useSettings.getState().setLocale(pathLocale);
  }, [pathLocale]);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.lang = locale;
    delete document.documentElement.dataset.wait;
    if (pathLocale) return;
    const own = locale === "de" ? germanTitle(pathname, (id) => { const key = `games.${id}.name`, name = translate("de", key); return name === key ? null : name; }) : null;
    showTitle(own);
    if (!own) return;
    // Next may write the page's title after this one.
    const head = new MutationObserver(() => showTitle(own));
    head.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => head.disconnect();
  }, [mounted, locale, pathLocale, pathname]);

  const value: I18nContextValue = {
    locale,
    t: (key, vars) => translate(locale, key, vars),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  return useContext(I18nContext);
}

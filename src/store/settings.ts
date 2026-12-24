import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Locale } from "@/lib/types";

interface SettingsState {
  locale: Locale;
  sound: boolean;
  haptics: boolean;
  /** Snow, lights and fireworks around the holidays. */
  festive: boolean;
  /** Move on by itself after a right answer. */
  quickNext: boolean;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  setSound: (sound: boolean) => void;
  setHaptics: (haptics: boolean) => void;
  setFestive: (festive: boolean) => void;
  setQuickNext: (quickNext: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set, get) => ({
      locale: "en",
      sound: false,
      haptics: true,
      festive: true,
      quickNext: false,
      setLocale: (locale) => set({ locale }),
      toggleLocale: () => set({ locale: get().locale === "en" ? "de" : "en" }),
      setSound: (sound) => set({ sound }),
      setHaptics: (haptics) => set({ haptics }),
      setFestive: (festive) => set({ festive }),
      setQuickNext: (quickNext) => set({ quickNext }),
    }),
    { name: "geonerds-settings" }
  )
);

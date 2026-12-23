"use client";

import { useEffect } from "react";
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "@/i18n/I18nProvider";
import { useAuth } from "@/store/auth";
import { SeasonSync } from "@/components/season/season-sync";
import { flushScores } from "@/lib/score-outbox";

export function Providers({ children }: { children: React.ReactNode }) {
  const refresh = useAuth((s) => s.refresh);
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Send scores that could not be saved earlier.
  const userId = useAuth((s) => s.user?.id);
  useEffect(() => {
    if (!userId) return;
    const send = () => void flushScores(userId);
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [userId]);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion="user"><I18nProvider><SeasonSync />{children}</I18nProvider></MotionConfig>
    </ThemeProvider>
  );
}

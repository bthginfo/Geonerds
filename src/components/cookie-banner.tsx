"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useConsent } from "@/store/consent";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";

const DELAY_MS = 15_000;

export function CookieBanner() {
  const { t } = useT();
  const choice = useConsent((s) => s.choice);
  const setChoice = useConsent((s) => s.setChoice);
  // Nothing is counted before a choice, so the question can wait until the visitor has seen the page.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (choice !== null || ready) return;
    const show = () => setReady(true);
    const onScroll = () => { if (window.scrollY > 240) show(); };
    const timer = window.setTimeout(show, DELAY_MS);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.clearTimeout(timer); window.removeEventListener("scroll", onScroll); };
  }, [choice, ready]);

  if (!ready || choice !== null) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        // Above the bottom bar or start button on phones, a small card in the corner on larger screens.
        className="cookie-banner pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 px-3 sm:bottom-4 sm:right-auto sm:px-4"
        role="region"
        aria-label={t("consent.title")}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-md rounded-3xl bg-card p-4 shadow-xl ring-1 ring-inset ring-border/60">
          <p className="text-[13px] leading-relaxed sm:text-sm">
            {t("consent.text")}{" "}
            <Link href="/privacy" className="font-semibold text-primary underline-offset-2 hover:underline">{t("consent.more")}</Link>
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="secondary" className="!px-3" onClick={() => setChoice("necessary")}>{t("consent.necessary")}</Button>
            <Button className="!px-3" onClick={() => setChoice("accepted")}>{t("consent.accept")}</Button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

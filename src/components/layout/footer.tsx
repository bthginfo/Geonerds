"use client";

import Link from "next/link";
import { useSettings } from "@/store/settings";
import { usePathname } from "next/navigation";
import { basePath } from "@/i18n/locale-path";
import { isGameScreen } from "@/lib/game-path";
import { Coffee } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";

const PAYPAL_URL = "https://paypal.me/JuliusIngelheim";

export function Footer() {
  const { t, locale } = useT();
  const pathname = basePath(usePathname());
  // Keep games chrome-free.
  if (isGameScreen(pathname)) return null;

  return (
    <footer className="site-chrome geo-nav-spacer mt-auto border-t border-border/60">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 px-4 py-6 text-center lg:flex-row lg:justify-between lg:text-left">
        <p className="text-balance text-sm text-muted-foreground">
          © <span suppressHydrationWarning>{new Date().getFullYear()}</span> GeoNerds. {t("footer.tagline")}
        </p>
        <nav className="flex flex-wrap items-center justify-center gap-x-5 text-sm text-muted-foreground">
          <Link href={locale === "de" ? "/" : "/de"} hrefLang={locale === "de" ? "en" : "de"} onClick={() => useSettings.getState().setLocale(locale === "de" ? "en" : "de")} className="inline-flex min-h-11 items-center px-1 hover:text-foreground">{locale === "de" ? "English" : "Deutsch"}</Link>
          <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-md transition-colors hover:text-foreground">
            {t("footer.privacy")}
          </Link>
          <Link href="/impressum" className="inline-flex min-h-11 items-center rounded-md transition-colors hover:text-foreground">
            {t("footer.imprint")}
          </Link>
          <Link href="/how-to" className="inline-flex min-h-11 items-center rounded-md transition-colors hover:text-foreground">
            {t("nav.howto")}
          </Link>
          <a
            href={PAYPAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-md transition-colors hover:text-foreground"
          >
            <Coffee className="h-3.5 w-3.5" aria-hidden />
            {t("footer.support")}
          </a>
        </nav>
      </div>
    </footer>
  );
}

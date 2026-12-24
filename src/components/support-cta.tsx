"use client";

import { Coffee } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

const PAYPAL_URL = "https://paypal.me/JuliusIngelheim";

/** Inline pill link — used after finishing a level. */
export function SupportLink({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <a
      href={PAYPAL_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-amber-600",
        className
      )}
    >
      <Coffee className="h-3.5 w-3.5" />
      {t("support.short")}
    </a>
  );
}

/** Friendly card — used at the bottom of the home page. */
export function SupportCard() {
  const { t } = useT();
  return (
    <div className="mt-8 border-t border-border pt-7">
      <h2 className="font-display text-xl font-bold leading-tight">{t("support.title")}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
        {t("support.text")}
      </p>
      <a
        href={PAYPAL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1.5 inline-flex min-h-11 items-center gap-2 rounded-lg text-[15px] font-semibold text-primary hover:underline"
      >
        <Coffee className="h-4 w-4" />
        {t("support.cta")}
      </a>
    </div>
  );
}

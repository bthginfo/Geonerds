"use client";

import { useT } from "@/i18n/I18nProvider";

// Named here instead of read from the catalogue: every game page would load all of its 200 kB.
const PREVIEW = "/images/adastra/iss006e022939.jpg";

export function AdastraSetupPhoto() {
  const { t } = useT();
  return <figure className="mt-4 overflow-hidden rounded-xl border border-sky-900/50 bg-[#061221]">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={PREVIEW} alt={t("adastra.photoAlt")} className="aspect-[2/1] w-full object-cover" />
    <figcaption className="flex flex-wrap justify-between gap-1 px-3 py-2 text-xs text-slate-300"><span>NASA / JSC</span><span>{t("adastra.idea")}</span></figcaption>
  </figure>;
}

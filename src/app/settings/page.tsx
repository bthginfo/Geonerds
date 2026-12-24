"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Loader2 } from "lucide-react";
import { AccountPanel } from "@/components/account/account-panel";
import { PageHead } from "@/components/layout/page-head";
import { useT } from "@/i18n/I18nProvider";
import { useSettings } from "@/store/settings";
import { useConsent } from "@/store/consent";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { scoreStore } from "@/lib/leaderboard/local";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clearGameplayStorage } from "@/lib/reset";

export default function SettingsPage() {
  const consent = useConsent((state) => state.choice);
  const setConsent = useConsent((state) => state.setChoice);
  const { t, locale } = useT();
  const { setLocale, sound, setSound, haptics, setHaptics, festive, setFestive, quickNext, setQuickNext } = useSettings();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(false);
  const clearLock = useRef(false);
  useEffect(() => setMounted(true), []);
  const de = locale === "de";

  async function clearData() {
    if (clearLock.current) return;
    clearLock.current = true;
    setClearing(true);
    setClearError(false);
    try {
      await scoreStore.clear();
      clearGameplayStorage(localStorage);
      localStorage.removeItem("geonerds-settings");
      location.reload();
    } catch {
      clearLock.current = false;
      setClearing(false);
      setClearError(true);
    }
  }

  return <div className="geo-page flex-1 !max-w-3xl">
    <PageHead title={t("settings.title")} back={{ href: "/profile", label: t("nav.profile") }} />
    <section id="account" className="mt-6 scroll-mt-24" aria-labelledby="settings-account-title"><h2 id="settings-account-title" className="geo-section-title mb-3">{t("account.title")}</h2><AccountPanel /></section>
    <Group title={de ? "Anzeige und Sprache" : "Display and language"}>
      <Setting title={t("settings.language")} wide><Segmented label={t("settings.language")} value={locale} options={[{ value: "en", label: "English" }, { value: "de", label: "Deutsch" }]} onChange={(value) => setLocale(value as Locale)} /></Setting>
      <Setting title={t("settings.theme")} wide><Segmented label={t("settings.theme")} value={mounted ? theme ?? "system" : "system"} options={[{ value: "light", label: t("settings.theme.light") }, { value: "dark", label: t("settings.theme.dark") }, { value: "system", label: de ? "Wie Gerät" : "Like device" }]} onChange={setTheme} /></Setting>
      <Setting title={de ? "Festliche Deko" : "Festive decorations"} description={de ? "Schnee, Lichter und Feuerwerk rund um Weihnachten und Silvester" : "Snow, lights and fireworks around Christmas and New Year"}><Switch label={de ? "Festliche Deko" : "Festive decorations"} checked={festive} onChange={setFestive} /></Setting>
    </Group>
    <Group title={de ? "Beim Spielen" : "While playing"}>
      <Setting title={de ? "Schnell weiter" : "Quick next"} description={de ? "Nach richtigen Antworten kommt sofort die nächste Frage" : "After right answers the next question follows at once"}><Switch label={de ? "Schnell weiter" : "Quick next"} checked={quickNext} onChange={setQuickNext} /></Setting>
      <Setting title={de ? "Töne" : "Sounds"} description={de ? "Kurze Töne bei Antworten und Erfolgen" : "Short sounds for answers and achievements"}><Switch label={de ? "Töne" : "Sounds"} checked={sound} onChange={setSound} /></Setting>
      <Setting title={de ? "Vibration" : "Vibration"} description={de ? "Leichtes Vibrieren, wenn dein Gerät das kann" : "A light vibration if your device supports it"}><Switch label={de ? "Vibration" : "Vibration"} checked={haptics} onChange={setHaptics} /></Setting>
    </Group>
    <Group title={de ? "Daten auf diesem Gerät" : "Data on this device"}>
      <Setting title={de ? "Anonyme Besuchsstatistik" : "Anonymous visitor statistics"} description={de ? "Zählt Seitenaufrufe mit Vercel Web Analytics, ohne Cookies und ohne Profil. Ausschalten wirkt nach dem nächsten Laden." : "Counts page views with Vercel Web Analytics, without cookies or a profile. Switching it off takes effect after the next page load."}><Switch label={de ? "Anonyme Besuchsstatistik" : "Anonymous visitor statistics"} checked={consent === "accepted"} onChange={(on) => setConsent(on ? "accepted" : "necessary")} /></Setting>
      <Setting title={de ? "Spielstände löschen" : "Delete saved games"} description={de ? "Entfernt Punkte, Sammlung, Abzeichen und Einstellungen aus diesem Browser. Dein Online-Konto bleibt." : "Removes scores, collection, badges and settings from this browser. Your online account stays."}><Button variant="secondary" className="text-danger" onClick={() => setConfirmOpen(true)}>{de ? "Löschen" : "Delete"}</Button></Setting>
    </Group>
    <p className="mt-6 text-sm"><Link href="/privacy" className="font-semibold text-primary hover:underline">{de ? "Datenschutzerklärung" : "Privacy policy"}</Link></p>
    <Modal open={confirmOpen} onClose={() => { if (!clearing) setConfirmOpen(false); }} title={de ? "Daten auf diesem Gerät löschen?" : "Clear data on this device?"}>
      <p className="text-sm leading-relaxed text-muted-foreground">{t("settings.clearConfirm")}</p><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{de ? "Dein Online-Konto und veröffentlichte Ergebnisse bleiben bestehen. Lokale Fortschritte lassen sich nicht wiederherstellen." : "Your online account and published scores remain. Local progress cannot be restored."}</p>
      {clearError && <p role="alert" className="mt-4 text-sm text-danger">{de ? "Die Daten konnten nicht vollständig gelöscht werden. Bitte versuche es erneut." : "The data could not be fully cleared. Please try again."}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-3"><Button data-autofocus variant="secondary" disabled={clearing} onClick={() => setConfirmOpen(false)}>{de ? "Abbrechen" : "Cancel"}</Button><Button variant="danger" disabled={clearing} onClick={() => void clearData()}>{clearing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{de ? "Lokale Daten löschen" : "Clear local data"}</Button></div>
    </Modal>
  </div>;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-8" aria-label={title}><h2 className="geo-section-title mb-3">{title}</h2><div className="divide-y divide-border rounded-3xl bg-card px-4 ring-1 ring-inset ring-border/60 sm:px-5">{children}</div></section>;
}

/** Name and explanation on the left, the control on the right; wide controls drop below on phones. */
function Setting({ title, description, wide = false, children }: { title: string; description?: string; wide?: boolean; children: React.ReactNode }) {
  return <div className={cn("flex min-w-0 justify-between gap-x-4 gap-y-2.5 py-3.5", wide ? "flex-col sm:flex-row sm:items-center" : "items-center")}><div className="min-w-0"><p className="font-semibold">{title}</p>{description && <p className="mt-0.5 max-w-md text-sm leading-snug text-muted-foreground">{description}</p>}</div><div className="shrink-0">{children}</div></div>;
}

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <div role="group" className="geo-segmented grid auto-cols-fr grid-flow-col" aria-label={label}>{options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className="geo-segment whitespace-nowrap">{option.label}</button>)}</div>;
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-11 min-w-14 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className={cn("inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", checked ? "bg-primary" : "bg-input")}><span className={cn("inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none", checked ? "translate-x-5" : "translate-x-0")} /></span></button>;
}

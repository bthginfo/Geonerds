import type { Metadata } from "next";

const TITLE = "GeoNerds – Geografie-Spiele und Quiz kostenlos";
const DESCRIPTION = "Kostenlose Geografie-Spiele online: Flaggen-Quiz, Länder auf der Karte finden, Hauptstädte, Umrisse und tägliche Rätsel. Ohne Anmeldung, ohne Werbung, auf Handy und Computer.";

export const metadata: Metadata = {
  title: { default: TITLE, template: "%s · GeoNerds" },
  description: DESCRIPTION,
  alternates: { canonical: "/de", languages: { en: "/", de: "/de", "x-default": "/" } },
  openGraph: { type: "website", siteName: "GeoNerds", title: TITLE, description: DESCRIPTION, url: "/de", locale: "de_DE", alternateLocale: ["en_US"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function GermanLayout({ children }: { children: React.ReactNode }) {
  return children;
}

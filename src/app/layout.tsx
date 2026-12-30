import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./season.css";
import { SITE_URL } from "@/lib/site";
import { LANGUAGE_SCRIPT } from "@/i18n/first-paint";
import { KNOWN_GAME_SCRIPT } from "@/lib/known-game";
import { seasonScript } from "@/lib/season";
import { Providers } from "@/components/providers";
import { Header } from "@/components/layout/header";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Footer } from "@/components/layout/footer";
import { CookieBanner } from "@/components/cookie-banner";
import { ConsentAnalytics } from "@/components/consent-analytics";
import { ServiceWorkerRegister } from "@/components/sw-register";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-mono", subsets: ["latin"], preload: false });
// Drawn after road signs: place names, titles and scores. Narrow enough for long German names.
const signs = Barlow_Semi_Condensed({ variable: "--font-signs", subsets: ["latin"], weight: ["600", "700"] });

const TITLE = "GeoNerds — Geography Games & Quizzes";
const DESCRIPTION =
  "Free geography quizzes and games: guess flags, capitals, country shapes, rivers and more. Play fast, beautiful geography trivia in English & German on desktop and mobile.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: "%s · GeoNerds",
  },
  description: DESCRIPTION,
  applicationName: "GeoNerds",
  keywords: [
    "geography quiz",
    "geography games",
    "flag quiz",
    "guess the flag",
    "capitals quiz",
    "country shapes",
    "world map game",
    "geography trivia",
    "Geografie Quiz",
    "Flaggen raten",
    "Hauptstädte Quiz",
    "Länder erraten",
    "Erdkunde Spiel",
    "Weltkarte Quiz",
  ],
  authors: [{ name: "Julius v. Ingelheim" }],
  creator: "Julius v. Ingelheim",
  alternates: {
    canonical: "/",
    languages: { en: "/", de: "/de", "x-default": "/" },
  },
  openGraph: {
    type: "website",
    siteName: "GeoNerds",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    locale: "en_US",
    alternateLocale: ["de_DE"],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  category: "games",
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: "GeoNerds", url: SITE_URL, description: DESCRIPTION, inLanguage: ["en", "de"], publisher: { "@id": `${SITE_URL}/#author` } },
    {
      "@type": "WebApplication", "@id": `${SITE_URL}/#app`, name: "GeoNerds", url: SITE_URL, description: DESCRIPTION,
      applicationCategory: "GameApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true,
      inLanguage: ["en", "de"], offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, author: { "@id": `${SITE_URL}/#author` },
    },
    { "@type": "Person", "@id": `${SITE_URL}/#author`, name: "Julius v. Ingelheim" },
  ],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fb" },
    { media: "(prefers-color-scheme: dark)", color: "#16191f" },
  ],
  width: "device-width",
  initialScale: 1,
  // Android: the page gets shorter when the keyboard opens, so the question stays in view.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${signs.variable} h-full`}>
      <body className="min-h-full antialiased">
        <script dangerouslySetInnerHTML={{ __html: `${LANGUAGE_SCRIPT};${KNOWN_GAME_SCRIPT};${seasonScript()}` }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <Providers>
          <div className="flex min-h-dvh flex-col">
            <Header />
            <main id="main-content" className="flex min-w-0 flex-1 flex-col">{children}</main>
            <Footer />
            <BottomNav />
          </div>
          <CookieBanner />
          <ConsentAnalytics />
          <ServiceWorkerRegister />
        </Providers>
      </body>
    </html>
  );
}

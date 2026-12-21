import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/how-to", "How to play", "Rules, controls and scoring for every GeoNerds geography game.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

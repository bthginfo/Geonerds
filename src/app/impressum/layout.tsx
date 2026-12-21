import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/impressum", "Imprint", "Imprint and contact for GeoNerds.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

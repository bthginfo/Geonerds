import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/privacy", "Privacy", "How GeoNerds handles data: local storage, accounts, anonymous counters and optional analytics.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

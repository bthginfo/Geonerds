import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/collection", "Country collection", "Collect all countries by answering correctly and unlock outlines, facts and national recipes.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

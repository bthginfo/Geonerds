import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/settings", "Settings", "Language, appearance, sound, privacy and account settings.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/daily", "Daily Challenge", "Today's geography challenge and daily puzzles: the same board for everyone, with a new one every day.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

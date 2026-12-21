import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/leaderboard", "Leaderboards", "See the best geography runs worldwide, on this device and in player duels, filtered by game and month.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

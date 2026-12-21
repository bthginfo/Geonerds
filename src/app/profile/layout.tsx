import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/profile", "Your profile", "Your GeoNerds level, points, streaks and badges.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

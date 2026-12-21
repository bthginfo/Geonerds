import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/badges", "Badges", "All GeoNerds badges, how to earn them and how close you are to the next one.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

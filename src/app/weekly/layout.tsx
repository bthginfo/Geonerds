import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/weekly", "Weekly Challenge", "Twenty tougher geography questions, the same for every player, with a new set each Monday.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

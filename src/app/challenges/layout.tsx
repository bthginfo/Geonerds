import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata("/challenges", "Geography duels", "Challenge another player or a bot to a geography duel: same questions, same order, one attempt each.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

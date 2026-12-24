import { Suspense } from "react";
import { ChallengeDashboard } from "@/components/challenges/challenge-dashboard";

export default function ChallengesPage() {
  return <Suspense fallback={<div className="geo-page" aria-busy="true"><div className="h-11 w-44 animate-pulse rounded-xl bg-muted" /><div className="mt-8 h-72 animate-pulse rounded-3xl bg-muted" /></div>}><ChallengeDashboard /></Suspense>;
}

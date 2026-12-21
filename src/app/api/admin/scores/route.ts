import { listAdminScores, reviewScore } from "@/lib/score-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = listAdminScores;
export const POST = reviewScore;

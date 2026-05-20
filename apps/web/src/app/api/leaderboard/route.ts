import { NextResponse } from "next/server";

import { getLeaderboard } from "@/lib/server/analyzer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    entries: getLeaderboard(),
    generatedAt: new Date().toISOString()
  });
}

import { NextResponse } from "next/server";

import { importOfficialGssocScores } from "@/lib/server/analyzer";
import { verifyCronRequest } from "@/lib/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function refreshLeaderboard() {
  const { imported, totalContributors } = await importOfficialGssocScores();

  return NextResponse.json({
    success: true,
    importedFromGssoc: imported,
    totalContributors,
    generatedAt: new Date().toISOString(),
    message: "Successfully imported official GSSoC scores!"
  });
}

export async function GET(request: Request) {
  if (!verifyCronRequest(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    return await refreshLeaderboard();
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to refresh leaderboard"
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!verifyCronRequest(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    return await refreshLeaderboard();
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to refresh leaderboard"
      },
      { status: 500 }
    );
  }
}

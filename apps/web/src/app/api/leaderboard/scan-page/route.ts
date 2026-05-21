import { NextResponse } from "next/server";

import { scanLeaderboardPage } from "@/lib/server/analyzer";
import { persistCache } from "@/lib/server/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("pageSize") || "100", 10) || 100)
    );

    const result = await scanLeaderboardPage(page, pageSize);
    await persistCache();

    return NextResponse.json({
      success: true,
      page,
      pageSize,
      ...result,
      message: `Scanned ${result.scanned}/${result.total} on page ${page}`
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to scan page"
      },
      { status: 500 }
    );
  }
}

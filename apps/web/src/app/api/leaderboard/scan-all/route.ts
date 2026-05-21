import { NextResponse } from "next/server";

import { runCronScanBatch } from "@/lib/server/analyzer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Legacy manual trigger — prefer /api/cron/scan-leaderboard on a schedule. */
export async function POST() {
  try {
    const result = await runCronScanBatch();
    return NextResponse.json({
      success: true,
      ...result,
      message: `Scanned ${result.scanned}/${result.batchSize}. ${result.pending} still pending.`
    });
  } catch (error) {
    console.error("[SCAN] Scan failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to scan contributors"
      },
      { status: 500 }
    );
  }
}

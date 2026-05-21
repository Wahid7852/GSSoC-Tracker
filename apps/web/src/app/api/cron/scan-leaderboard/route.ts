import { NextResponse } from "next/server";

import { runCronScanBatch } from "@/lib/server/analyzer";
import { verifyCronRequest } from "@/lib/server/cron-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!verifyCronRequest(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runCronScanBatch();

    return NextResponse.json({
      success: true,
      ...result,
      message:
        result.batchSize === 0
          ? "All contributors already scanned."
          : `Scanned ${result.scanned}/${result.batchSize} this run. ${result.pending} still pending.`
    });
  } catch (error) {
    console.error("[CRON] scan-leaderboard failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Cron scan failed"
      },
      { status: 500 }
    );
  }
}

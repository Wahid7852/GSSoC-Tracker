import { NextResponse } from "next/server";

import { getUserAnalysis } from "@/lib/server/analyzer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await params;
    const analysis = await getUserAnalysis(username);
    return NextResponse.json(analysis);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to scan user."
      },
      { status: 400 }
    );
  }
}

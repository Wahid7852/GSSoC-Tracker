import { NextResponse } from "next/server";

import { getLeaderboard } from "@/lib/server/analyzer";

export const runtime = "nodejs";
export const revalidate = 300;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  
  const data = await getLeaderboard(page, 100);
  return NextResponse.json({
    ...data,
    generatedAt: new Date().toISOString()
  });
}

import { NextResponse } from "next/server";

import {
  getOfficialProjects,
  refreshOfficialProjects
} from "@/lib/server/projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const projects = await getOfficialProjects();

  return NextResponse.json({
    projects,
    count: projects.length,
    refreshed: false,
    generatedAt: new Date().toISOString()
  });
}

export async function POST() {
  try {
    const projects = await refreshOfficialProjects();

    return NextResponse.json({
      projects,
      count: projects.length,
      refreshed: true,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to refresh official project list."
      },
      { status: 502 }
    );
  }
}

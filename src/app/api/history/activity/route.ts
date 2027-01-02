import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const utcTime = z.iso.datetime();

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const from = utcTime.parse(searchParams.get("from"));
    const to = utcTime.parse(searchParams.get("to"));
    const { app } = await getAppContainer();
    const activity = await app.getStudyActivity(from, to);
    return NextResponse.json({ activity });
  } catch (err) {
    return handleApiError(err);
  }
}

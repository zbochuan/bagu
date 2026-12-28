import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { adaptHistory } from "@/app/api/_lib/adapters";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const limitParam = url.searchParams.get("limit");
    const limit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const { app } = await getAppContainer();
    const data = await app.getHistory({
      limit: limit && Number.isFinite(limit) && limit > 0 ? limit : undefined,
    });
    return NextResponse.json(adaptHistory(data));
  } catch (err) {
    return handleApiError(err);
  }
}

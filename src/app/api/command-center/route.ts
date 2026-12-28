import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { adaptCommandCenter } from "@/app/api/_lib/adapters";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { app } = await getAppContainer();
    const data = await app.getCommandCenter();
    return NextResponse.json(adaptCommandCenter(data));
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { loadCheatsheets } from "@/infrastructure/content";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const cheatsheets = loadCheatsheets();
    return NextResponse.json({ cheatsheets });
  } catch (err) {
    return handleApiError(err);
  }
}

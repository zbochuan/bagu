import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { loadCheatsheets } from "@/infrastructure/content";
import { adaptSessionDetail } from "@/app/api/_lib/adapters";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const { app } = await getAppContainer();
    const [detail, settings] = await Promise.all([
      app.getSessionDetail(id),
      app.getSettings(),
    ]);
    const cheatsheets = loadCheatsheets();
    const adapted = adaptSessionDetail(detail, {
      privacyPolicy: settings.privacyPolicy,
      vimEnabled: settings.vimEnabled,
      cheatsheets,
    });
    if (!adapted) {
      return NextResponse.json(
        { error: "Session card or snapshot not found", code: "NOT_FOUND" },
        { status: 404 },
      );
    }
    return NextResponse.json(adapted);
  } catch (err) {
    return handleApiError(err);
  }
}

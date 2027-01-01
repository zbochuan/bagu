import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { adaptCommandCenter } from "@/app/api/_lib/adapters";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const budgetParam = searchParams.get("budgetMinutes");
    const parsedBudget = budgetParam ? Number.parseInt(budgetParam, 10) : undefined;
    const excludeParam = searchParams.get("exclude");
    const excludeIds = excludeParam
      ? excludeParam.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const { app } = await getAppContainer();
    const data = await app.getCommandCenter({
      budgetMinutes:
        typeof parsedBudget === "number" && Number.isFinite(parsedBudget)
          ? parsedBudget
          : undefined,
      excludeIds,
      resumeIds: searchParams.getAll("resume"),
      resumeSessionId: searchParams.get("resumeSession") ?? undefined,
    });
    return NextResponse.json(adaptCommandCenter(data));
  } catch (err) {
    return handleApiError(err);
  }
}

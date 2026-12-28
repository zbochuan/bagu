import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { CardTypeSchema } from "@/core/contracts";
import { guardGet, handleApiError } from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const rawType = url.searchParams.get("type");
    const type = rawType ? CardTypeSchema.parse(rawType) : undefined;
    const domain = url.searchParams.get("domain") ?? undefined;
    const skillId = url.searchParams.get("skillId") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;
    const includeArchived = url.searchParams.get("includeArchived") === "true";

    const { app } = await getAppContainer();
    const cards = await app.listCards({
      type,
      domain,
      skillId,
      search,
      includeArchived,
    });
    return NextResponse.json({ cards, passedIds: type === "leetcode" ? await app.passedCardIds() : [] });
  } catch (err) {
    return handleApiError(err);
  }
}

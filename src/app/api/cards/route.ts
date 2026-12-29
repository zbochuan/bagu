import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { CardTypeSchema } from "@/core/contracts";
import { loadCardMasteryMap } from "@/infrastructure/content/card-mastery";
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

    const { app, dbHandle } = await getAppContainer();
    const [cards, passedIds, activeDrafts] = await Promise.all([
      app.listCards({
        type,
        domain,
        skillId,
        search,
        includeArchived,
      }),
      app.passedCardIds(),
      app.listActiveDrafts(),
    ]);
    const masteryByCardId = await loadCardMasteryMap(dbHandle.db, cards, passedIds);
    const activeDraftsByCardId: Record<
      string,
      {
        sessionId: string;
        stage: string;
        mode: string;
        version: number;
        updatedAt: string;
        elapsedSeconds: number;
        count: number;
      }
    > = {};
    for (const draft of activeDrafts) {
      const existing = activeDraftsByCardId[draft.cardId];
      if (!existing) {
        activeDraftsByCardId[draft.cardId] = {
          sessionId: draft.id,
          stage: draft.stage,
          mode: draft.mode,
          version: draft.version,
          updatedAt: draft.updatedAt,
          elapsedSeconds: draft.elapsedSeconds,
          count: 1,
        };
      } else {
        existing.count += 1;
      }
    }

    return NextResponse.json({
      cards,
      passedIds,
      masteryByCardId,
      activeDraftsByCardId,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const DeleteEvidenceBodySchema = z.object({
  sessionId: z.string().min(1).optional(),
  olderThanDays: z.number().int().nonnegative().optional(),
  deleteFsrsHistory: z.boolean().default(false),
});

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = DeleteEvidenceBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();

    if (body.sessionId) {
      const result = await app.deleteRawEvidence({
        sessionId: body.sessionId,
        deleteFsrsHistory: body.deleteFsrsHistory,
      });
      return NextResponse.json(result);
    }

    const cutoffMs =
      Date.now() - (body.olderThanDays ?? 0) * 24 * 60 * 60 * 1000;
    const targets = await app.listEvidenceSessionIds(new Date(cutoffMs).toISOString());
    let observationsDeleted = 0;
    let messagesDeleted = 0;
    let assessmentsInvalidated = 0;
    let weaknessesRebuilt = 0;
    for (const target of targets) {
      const res = await app.deleteRawEvidence({
        sessionId: target,
        deleteFsrsHistory: body.deleteFsrsHistory,
      });
      observationsDeleted += res.observationsDeleted;
      messagesDeleted += res.messagesDeleted;
      assessmentsInvalidated += res.assessmentsInvalidated;
      weaknessesRebuilt = Math.max(weaknessesRebuilt, res.weaknessesRebuilt);
    }
    return NextResponse.json({
      sessionsProcessed: targets.length,
      observationsDeleted,
      messagesDeleted,
      assessmentsInvalidated,
      fsrsHistoryPreserved: !body.deleteFsrsHistory,
      weaknessesRebuilt,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

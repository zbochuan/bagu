import { sessionReviewItem, sessionSnapshot } from "@/app/api/_lib/adapters";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  AssistLevelSchema,
  SafeIdentifierSchema,
  SessionModeSchema,
  StrictnessSchema,
} from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const StartSessionBodySchema = z.object({
  reuseDraft: z.union([z.boolean(), z.literal("independent")]).optional(),
  excludedDraftId: z.string().min(1).optional(),
  cardId: SafeIdentifierSchema,
  reviewItemId: z.string().min(1).nullable().optional(),
  parentSessionId: z.string().min(1).nullable().optional(),
  mode: SessionModeSchema.optional(),
  strictness: StrictnessSchema.optional(),
  assistLevel: AssistLevelSchema.optional(),
});

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = StartSessionBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const result = await app.startSession(body);
    return NextResponse.json({
      ...result,
      reviewItem: sessionReviewItem(result.session, result.snapshot, result.reviewItem),
      snapshot: sessionSnapshot(result.session, result.snapshot),
    }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

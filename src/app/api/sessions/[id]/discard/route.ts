// @see doc/subsystems/session-and-scheduling.md
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const DiscardDraftBodySchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const { id } = await context.params;
    const body = DiscardDraftBodySchema.parse(parsed.data ?? {});
    const { app } = await getAppContainer();
    const result = await app.discardDraft({
      sessionId: id,
      expectedVersion: body.expectedVersion,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { AssistLevelSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const CheckpointBodySchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  draftCode: z.string().optional(),
  draftAnswer: z.string().optional(),
  elapsedSeconds: z.number().int().nonnegative().optional(),
  assistLevel: AssistLevelSchema.optional(),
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
    const body = CheckpointBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const session = await app.checkpointDraft({ sessionId: id, ...body });
    return NextResponse.json({ session });
  } catch (err) {
    return handleApiError(err);
  }
}

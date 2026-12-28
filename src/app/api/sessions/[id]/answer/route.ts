import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const AnswerBodySchema = z.object({
  answer: z.string().min(1),
  expectedVersion: z.number().int().positive().optional(),
  operationId: z.string().min(1).optional(),
  skipRemainingProbes: z.boolean().optional(),
  draftCode: z.string().optional(),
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
    const body = AnswerBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    let expectedVersion = body.expectedVersion;
    if (body.draftCode !== undefined) {
      const checkpoint = await app.checkpointDraft({
        sessionId: id,
        expectedVersion: body.expectedVersion,
        draftCode: body.draftCode,
      });
      expectedVersion = checkpoint.version;
    }
    const result = await app.submitAnswer({
      expectedVersion,
      sessionId: id,
      answer: body.answer,
      operationId: body.operationId,
      skipRemainingProbes: body.skipRemainingProbes,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

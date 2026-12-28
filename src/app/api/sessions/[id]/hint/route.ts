import { assistantResponse } from "@/app/api/_lib/assistant";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { HintTierSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const HintBodySchema = z.object({
  tier: HintTierSchema,
  expectedVersion: z.number().int().positive().optional(),
  operationId: z.string().min(1).optional(),
  draftCode: z.string().optional(),
  draftAnswer: z.string().optional(),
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
    const body = HintBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    let expectedVersion = body.expectedVersion;
    if (body.draftCode !== undefined || body.draftAnswer !== undefined) {
      const checkpoint = await app.checkpointDraft({
        sessionId: id,
        expectedVersion: body.expectedVersion,
        draftCode: body.draftCode,
        draftAnswer: body.draftAnswer,
      });
      expectedVersion = checkpoint.version;
    }
    return await assistantResponse(request, options => app.requestHint({
      ...options,
      expectedVersion,
      sessionId: id,
      tier: body.tier,
      operationId: body.operationId,
    }));
  } catch (err) {
    return handleApiError(err);
  }
}

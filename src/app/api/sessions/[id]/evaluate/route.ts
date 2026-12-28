import { assistantResponse } from "@/app/api/_lib/assistant";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { AssessmentVerdictSchema, SafeIdentifierSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const EvaluateBodySchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  operationId: z.string().min(1).optional(),
  preferManual: z.boolean().optional(),
  manualAssessments: z
    .array(
      z.object({
        criterionId: SafeIdentifierSchema,
        verdict: AssessmentVerdictSchema,
        rationale: z.string().optional(),
        evidenceIds: z.array(z.string()).optional(),
      }),
    )
    .optional(),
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
    const body = EvaluateBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    return await assistantResponse(request, options => app.evaluateSession({ ...options, sessionId: id, ...body }));
  } catch (err) {
    return handleApiError(err);
  }
}

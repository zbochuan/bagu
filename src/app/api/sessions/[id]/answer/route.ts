import { assistantResponse } from "@/app/api/_lib/assistant";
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
  intent: z.enum(["answer", "question"]).optional(),
  locale: z.enum(["en", "zh"]).optional(),
  expectedVersion: z.number().int().positive().optional(),
  operationId: z.string().min(1).optional(),
  skipRemainingProbes: z.boolean().optional(),
  draftCode: z.string().optional(),
}).refine(body => body.intent !== "question" || body.draftCode === undefined, {
  message: "Checkpoint code separately before asking a question.",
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
    return await assistantResponse(request, options => app.submitAnswer({
      ...options,
      expectedVersion,
      sessionId: id,
      answer: body.answer,
      intent: body.intent,
      locale: body.locale,
      operationId: body.operationId,
      skipRemainingProbes: body.skipRemainingProbes,
    }));
  } catch (err) {
    return handleApiError(err);
  }
}

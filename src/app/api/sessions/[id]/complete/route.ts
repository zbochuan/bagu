import { NextResponse } from "next/server";
import { getAppContainer } from "@/application";
import { CompletionRequestSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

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
    const body = CompletionRequestSchema.parse({
      ...(typeof parsed.data === "object" && parsed.data !== null ? parsed.data : {}),
      sessionId: id,
    });
    const { app } = await getAppContainer();
    const result = await app.completeSession(body);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

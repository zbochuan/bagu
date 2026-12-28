import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const RunBodySchema = z.object({
  code: z.string(),
  expectedVersion: z.number().int().positive().optional(),
  operationId: z.string().min(1).optional(),
  timeoutMs: z.number().int().positive().max(30_000).optional(),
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
    const body = RunBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const result = await app.runCode({ sessionId: id, ...body });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

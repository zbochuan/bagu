import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const PauseBodySchema = z.object({
  expectedVersion: z.number().int().positive().optional(),
  elapsedSeconds: z.number().int().nonnegative().optional(),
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
    const body = PauseBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const session = await app.pauseSession({ sessionId: id, ...body });
    return NextResponse.json({ session });
  } catch (err) {
    return handleApiError(err);
  }
}

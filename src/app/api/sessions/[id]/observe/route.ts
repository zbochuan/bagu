import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { ObservationEventTypeSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const ObserveBodySchema = z.object({
  eventType: ObservationEventTypeSchema,
  payload: z.record(z.string(), z.unknown()).optional(),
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
    const body = ObserveBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const observation = await app.recordObservation({
      sessionId: id,
      eventType: body.eventType,
      payload: body.payload,
    });
    return NextResponse.json({ observation });
  } catch (err) {
    return handleApiError(err);
  }
}

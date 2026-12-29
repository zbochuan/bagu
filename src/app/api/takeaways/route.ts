import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { SafeIdentifierSchema } from "@/core/contracts";
import {
  guardGet,
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const SaveTakeawayBodySchema = z.object({
  id: z.string().min(1).optional(),
  cardId: SafeIdentifierSchema,
  skillId: SafeIdentifierSchema.nullable().optional(),
  sessionId: z.string().min(1).nullable().optional(),
  note: z.string().trim().min(1).max(280),
});

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const cardId = url.searchParams.get("cardId") ?? undefined;
    const skillId = url.searchParams.get("skillId") ?? undefined;
    const sessionId = url.searchParams.get("sessionId") ?? undefined;
    const { app } = await getAppContainer();
    const takeaways = await app.listTakeaways({ cardId, skillId, sessionId });
    return NextResponse.json({ takeaways });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = SaveTakeawayBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const takeaway = await app.saveTakeaway({
      id: body.id,
      cardId: body.cardId,
      skillId: body.skillId ?? null,
      sessionId: body.sessionId ?? null,
      note: body.note,
    });
    return NextResponse.json({ takeaway });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Missing takeaway id", code: "VALIDATION_ERROR" },
        { status: 400 },
      );
    }
    const { app } = await getAppContainer();
    const result = await app.deleteTakeaway(id);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const ManageWeaknessBodySchema = z.object({
  action: z.enum(["confirm", "dismiss", "create_review_item"]),
  prompt: z.string().min(1).optional(),
  successCondition: z.string().min(1).optional(),
  targetCardId: z.string().min(1).optional(),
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
    const body = ManageWeaknessBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const result = await app.manageWeakness({ weaknessId: id, ...body });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import { SafeIdentifierSchema } from "@/core/contracts";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const EnrollWeaknessBodySchema = z.object({
  skillId: SafeIdentifierSchema,
  title: z.string().min(1),
  prompt: z.string().min(1).optional(),
  successCondition: z.string().min(1).optional(),
  targetCardId: SafeIdentifierSchema.optional(),
  sessionId: z.string().min(1).optional(),
  taskKey: SafeIdentifierSchema.nullable().optional(),
});

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = EnrollWeaknessBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const result = await app.enrollSkillWeakness(body);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getAppContainer } from "@/application";
import {
  AssistLevelSchema,
  PrivacyPolicySchema,
  ProviderConfigSchema,
  SessionModeSchema,
  StrictnessSchema,
} from "@/core/contracts";
import {
  guardGet,
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const UpdateSettingsBodySchema = z.object({
  privacyPolicy: PrivacyPolicySchema.optional(),
  defaultMode: SessionModeSchema.optional(),
  defaultStrictness: StrictnessSchema.optional(),
  defaultAssistLevel: AssistLevelSchema.optional(),
  retentionDays: z.number().int().positive().max(3650).optional(),
  activeProviderId: z.string().min(1).nullable().optional(),
  providers: z.array(ProviderConfigSchema).optional(),
  vimEnabled: z.boolean().optional(),
});

export async function GET(request: Request) {
  const denied = guardGet(request);
  if (denied) return denied;

  try {
    const { app } = await getAppContainer();
    const settings = await app.getSettings();
    return NextResponse.json(settings);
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
    const body = UpdateSettingsBodySchema.parse(parsed.data);
    const { app } = await getAppContainer();
    const updated = await app.updateSettings(body);
    return NextResponse.json(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

// @see doc/subsystems/examiner-and-assistant.md
import { NextResponse } from "next/server";
import { z } from "zod";
import { PrivacyPolicySchema, ProviderConfigSchema } from "@/core/contracts";
import { testProviderConnection } from "@/infrastructure/llm/connection-test";
import {
  guardMutating,
  handleApiError,
  parseJsonBody,
} from "@/app/api/_lib/http";

export const dynamic = "force-dynamic";

const TestProviderBodySchema = z.object({
  provider: ProviderConfigSchema,
  privacyPolicy: PrivacyPolicySchema.optional(),
  apiKey: z.string().max(512).optional(),
});

export async function POST(request: Request) {
  const denied = guardMutating(request);
  if (denied) return denied;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  try {
    const body = TestProviderBodySchema.parse(parsed.data);
    const result = await testProviderConnection({
      provider: body.provider,
      privacyPolicy: body.privacyPolicy,
      apiKey: body.apiKey,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
